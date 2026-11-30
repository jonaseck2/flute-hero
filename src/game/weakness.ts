import type { Grade } from './grading';

/**
 * One judged note of one run. `grade` null = missed. `cents` = mean pitch error over the held
 * note (+ sharp). `wobble` = pitch standard deviation in cents. `clean` = tone cut-offs met.
 * `dtMs` = onset error (+ late), null when no onset was found. `prevMidi` = previous note, null at the start.
 */
export type NoteStat = {
  midi: number; prevMidi: number | null; grade: Grade | null; cents: number; wobble: number;
  clean: boolean; dtMs: number | null; beats: number;
};

export type Weakness = {
  kind: 'note' | 'transition' | 'air' | 'tonguing' | 'rhythm';
  midi?: number; from?: number; to?: number; airDir?: 'sharp' | 'flat' | 'wobble'; beats?: number; evidence: number;
};

export const MIN_EVIDENCE = 3;
export const MAX_RUNS = 10;
const CENTS_LIMIT = 25;
const WOBBLE_LIMIT = 12;
const DT_LIMIT = 120;

const missed = (s: NoteStat): boolean => s.grade === null || s.grade === 'close';

/**
 * Occurrence per kind (counted over the last 10 runs):
 * - transition: a note with prevMidi != midi that was missed (grade null or close). Key from>to.
 * - note: a note that was missed (any predecessor). Key midi.
 * - air: a note that was not missed and not clean, with |cents| > 25 (sharp/flat by sign) or wobble > 12.
 *   Key = direction; a wobbly note counts as 'wobble' only when its mean is inside +-25 cents.
 * - tonguing: a repeated note (prevMidi == midi) with grade null. One key for all pitches, so repeats on different notes add up (a single-pitch repeat ties with 'note' and loses).
 * - rhythm: a note with |dtMs| > 120. Key = beats length + sign (early/late), so "consistently the same sign".
 */
function tally<K extends string>(runs: NoteStat[][], key: (s: NoteStat) => K | null): Map<K, number> {
  const m = new Map<K, number>();
  for (const run of runs.slice(-MAX_RUNS)) for (const s of run) {
    const k = key(s);
    if (k !== null) m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

/** Highest count, ties to the smallest key (deterministic). */
function top<K extends string>(m: Map<K, number>): [K, number] | null {
  let best: [K, number] | null = null;
  for (const [k, n] of [...m].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))) {
    if (!best || n > best[1]) best = [k, n];
  }
  return best && best[1] >= MIN_EVIDENCE ? best : null;
}

export function pickWeakness(runs: NoteStat[][]): Weakness | null {
  const cands: Weakness[] = []; // pushed in priority order
  const tr = top(tally(runs, (s) => (s.prevMidi !== null && s.prevMidi !== s.midi && missed(s) ? `${s.prevMidi}>${s.midi}` : null)));
  if (tr) {
    const [from, to] = tr[0].split('>').map(Number);
    cands.push({ kind: 'transition', from, to, evidence: tr[1] });
  }
  const no = top(tally(runs, (s) => (missed(s) ? String(s.midi) : null)));
  if (no) cands.push({ kind: 'note', midi: Number(no[0]), evidence: no[1] });
  const air = top(tally(runs, (s): 'sharp' | 'flat' | 'wobble' | null => {
    if (missed(s) || s.clean) return null;
    if (s.cents > CENTS_LIMIT) return 'sharp';
    if (s.cents < -CENTS_LIMIT) return 'flat';
    return s.wobble > WOBBLE_LIMIT ? 'wobble' : null;
  }));
  if (air) cands.push({ kind: 'air', airDir: air[0], evidence: air[1] });
  const to = top(tally(runs, (s) => (s.prevMidi === s.midi && s.grade === null ? 'all' : null)));
  if (to) cands.push({ kind: 'tonguing', evidence: to[1] });
  const rh = top(tally(runs, (s) => (s.dtMs !== null && Math.abs(s.dtMs) > DT_LIMIT ? `${s.beats}${s.dtMs > 0 ? 'L' : 'E'}` : null)));
  if (rh) cands.push({ kind: 'rhythm', beats: Number(rh[0].slice(0, -1)), evidence: rh[1] });
  let best: Weakness | null = null;
  for (const c of cands) if (!best || c.evidence > best.evidence) best = c; // strict >: earlier priority wins ties
  return best;
}
