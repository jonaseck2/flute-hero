import type { Grade } from './grading';
import { TONE } from './toneConfig';

/**
 * One judged note of one run. `grade` null = missed. `cents` = mean pitch error over the held
 * note (+ sharp). `wobble` = pitch standard deviation in cents. `clean` = tone cut-offs met.
 * `dtMs` = onset error (+ late), null when no onset was found. `prevMidi` = previous note, null at the start.
 */
export type NoteStat = {
  midi: number; prevMidi: number | null; grade: Grade | null; cents: number; wobble: number;
  clean: boolean; dtMs: number | null; beats: number; // beats = the note's length
  firstTry: boolean; // false: a Practice hit that needed retries (old data: true)
  squeak?: boolean; // the tone had a squeak (progression evidence; pickWeakness ignores it)
  slur?: boolean; // the hit onset was detected slurred (T4 evidence); pickWeakness ignores it
};

export type Weakness = {
  kind: 'note' | 'transition' | 'air' | 'tonguing' | 'rhythm' | 'dotted' | 'crisp';
  midi?: number; from?: number; to?: number; airDir?: 'sharp' | 'flat' | 'wobble'; noteBeats?: number; evidence: number;
};

export const MIN_EVIDENCE = 3;
export const MAX_RUNS = 10;
/** A key also needs this share of its opportunities (e.g. 3 of 100 plays of a note is not a weakness). */
export const MIN_RATE = 0.1;
export const DT_LIMIT = 120;
/** The short note after a dotted note is off by more than this. */
const DOTTED_LIMIT = 60;
const DOTTED = 0.75;
const SHORT = 0.25;
/** Above this tempo (sixteenth < 125 ms) the detector misses sixteenths (measured: 1:1 up to 120 bpm, 20 of 160 missed at 140). */
export const CRISP_MAX_BPM = 120;

/** No clean hit: nothing sounded, or the pitch was off (air judges tone, so a retried hit still counts there). */
const noHit = (s: NoteStat): boolean => s.grade === null || s.grade === 'close';
/** noHit, or a Practice hit that needed retries. */
const missed = (s: NoteStat): boolean => noHit(s) || !s.firstTry;

/**
 * Occurrence per kind (counted over the last 10 runs):
 * - transition: a note with prevMidi != midi that was missed (grade null or close). Key from>to.
 * - note: a note that was missed (any predecessor). Key midi.
 * - air: a note that was not missed and not clean, with |cents| > 25 (sharp/flat by sign) or wobble > 12.
 *   Key = direction; a wobbly note counts as 'wobble' only when its mean is inside +-25 cents.
 * - tonguing: a repeated note (prevMidi == midi) with grade null. One key for all pitches, so repeats on different notes add up (a single-pitch repeat ties with 'note' and loses).
 * Practice: a hit that needed retries (firstTry false) is a miss for note, transition and tonguing. Practice has no
 *   timing (dtMs null), so its notes are left out of the rhythm denominator.
 * - rhythm: a note with |dtMs| > 120. Key = note length + sign (early/late), so "consistently the same sign".
 * A key needs >= 3 occurrences and >= 10 % of its opportunities (transition: plays of that pair; note: plays of
 * that pitch; air: all notes; tonguing: repeated notes; rhythm: notes of that length).
 * tonguing and air also carry `midi`: the most frequent pitch among the counted notes (smallest on tie).
 */
function tally<K extends string>(runs: NoteStat[][], key: (s: NoteStat) => K | null): Map<K, number> {
  const m = new Map<K, number>();
  for (const run of runs.slice(-MAX_RUNS)) for (const s of run) {
    const k = key(s);
    if (k !== null) m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

/** Highest count meeting MIN_EVIDENCE and MIN_RATE, ties to the smallest key (deterministic). */
function top<K extends string>(m: Map<K, number>, opp: (k: K) => number): [K, number] | null {
  let best: [K, number] | null = null;
  for (const [k, n] of [...m].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))) {
    if (n < MIN_EVIDENCE || n < MIN_RATE * opp(k) - 1e-9) continue;
    if (!best || n > best[1]) best = [k, n];
  }
  return best;
}

/** Most frequent pitch among the notes `pick` accepts, smallest on tie. */
function modeMidi(runs: NoteStat[][], pick: (s: NoteStat) => boolean): number {
  const m = new Map<number, number>();
  for (const run of runs.slice(-MAX_RUNS)) for (const s of run) if (pick(s)) m.set(s.midi, (m.get(s.midi) ?? 0) + 1);
  let best = -1, bn = 0;
  for (const [k, n] of [...m].sort((a, b) => a[0] - b[0])) if (n > bn) { best = k; bn = n; }
  return best;
}

/**
 * March kinds (only when `march` is true, the default):
 * - dotted: the note after a 0.75-beat note, off by > 60 ms (either way). Opportunities: notes after a 0.75-beat note.
 * - crisp: a repeated note of <= 0.25 beat with grade null (the tongued repeat merged). Opportunities: such notes.
 *   Only when `opts.bpm` is undefined or <= CRISP_MAX_BPM: faster sixteenths are missed by the detector, so a miss says nothing about the player.
 * - dotted opportunities exclude notes without timing (dtMs null).
 */
export function pickWeakness(runs: NoteStat[][], opts: Omit<WeaknessOpts, 'preferSongIds'> = {}): Weakness | null {
  const march = opts.march ?? true;
  const cands: Weakness[] = []; // pushed in priority order, the march kinds first (they are more specific than note and tonguing)
  const all = runs.slice(-MAX_RUNS).flat();
  const count = (f: (s: NoteStat) => boolean): number => all.filter(f).length;
  if (march) {
    const afterDotted = (run: NoteStat[], i: number): boolean => i > 0 && Math.abs(run[i - 1]!.beats - DOTTED) < 1e-6;
    let dOpp = 0, dHit = 0;
    for (const run of runs.slice(-MAX_RUNS)) run.forEach((st, i) => {
      if (!afterDotted(run, i)) return;
      if (st.dtMs === null) return; // Practice and missed notes carry no timing: not an opportunity
      dOpp++;
      if (Math.abs(st.dtMs) > DOTTED_LIMIT) dHit++;
    });
    if (dHit >= MIN_EVIDENCE && dHit >= MIN_RATE * dOpp - 1e-9) cands.push({ kind: 'dotted', evidence: dHit });
    const quick = (st: NoteStat): boolean => st.prevMidi === st.midi && st.beats <= SHORT + 1e-6;
    const crispOk = opts.bpm === undefined || opts.bpm <= CRISP_MAX_BPM;
    const cr = !crispOk ? null : top(tally(runs, (st) => (quick(st) && st.grade === null ? 'all' : null)), () => count(quick));
    if (cr) cands.push({ kind: 'crisp', midi: modeMidi(runs, (st) => quick(st) && st.grade === null), evidence: cr[1] });
  }
  const trKey = (s: NoteStat): string | null => (s.prevMidi !== null && s.prevMidi !== s.midi && missed(s) ? `${s.prevMidi}>${s.midi}` : null);
  const tr = top(tally(runs, trKey), (k) => {
    const [f, t] = k.split('>').map(Number);
    return count((s) => s.prevMidi === f && s.midi === t);
  });
  if (tr) {
    const [from, to] = tr[0].split('>').map(Number);
    cands.push({ kind: 'transition', from, to, evidence: tr[1] });
  }
  const no = top(tally(runs, (s) => (missed(s) ? String(s.midi) : null)), (k) => count((s) => s.midi === Number(k)));
  if (no) cands.push({ kind: 'note', midi: Number(no[0]), evidence: no[1] });
  const airKey = (s: NoteStat): 'sharp' | 'flat' | 'wobble' | null => {
    if (noHit(s) || s.clean) return null;
    if (s.cents > TONE.cents) return 'sharp';
    if (s.cents < -TONE.cents) return 'flat';
    return s.wobble > TONE.wobble ? 'wobble' : null;
  };
  const air = top(tally(runs, airKey), () => all.length);
  if (air) cands.push({ kind: 'air', airDir: air[0], midi: modeMidi(runs, (s) => airKey(s) === air[0]), evidence: air[1] });
  const tonKey = (s: NoteStat): 'all' | null => (s.prevMidi === s.midi && (s.grade === null || !s.firstTry) ? 'all' : null);
  const to = top(tally(runs, tonKey), () => count((s) => s.prevMidi === s.midi));
  if (to) cands.push({ kind: 'tonguing', midi: modeMidi(runs, (s) => tonKey(s) !== null), evidence: to[1] });
  const rh = top(
    tally(runs, (s) => (s.dtMs !== null && Math.abs(s.dtMs) > DT_LIMIT ? `${s.beats}${s.dtMs > 0 ? 'L' : 'E'}` : null)),
    (k) => count((s) => s.dtMs !== null && s.beats === Number(k.slice(0, -1))),
  );
  if (rh) cands.push({ kind: 'rhythm', noteBeats: Number(rh[0].slice(0, -1)), evidence: rh[1] });
  let best: Weakness | null = null;
  for (const c of cands) if (!best || c.evidence > best.evidence) best = c; // strict >: earlier priority wins ties
  return best;
}

/** `perSong` gives one song's own march/bpm, overriding the shared ones (the drill screen picks with the song's own). */
export type WeaknessOpts = { march?: boolean; bpm?: number; preferSongIds?: string[]; perSong?: (songId: string) => { march?: boolean; bpm?: number } };

/**
 * The weakness to drill across several songs (run stats per song id). The highest evidence wins. On equal
 * evidence a song in `opts.preferSongIds` (a goal song) wins, then the first song in the object's order.
 * `march` and `bpm` apply to every song, so pass them only when they hold for all of them.
 */
export function pickWeaknessAcross(
  bySong: Record<string, NoteStat[][]>,
  opts: WeaknessOpts = {},
): { songId: string; weakness: Weakness } | null {
  const prefer = new Set(opts.preferSongIds ?? []);
  let best: { songId: string; weakness: Weakness } | null = null;
  for (const [songId, runs] of Object.entries(bySong)) {
    const weakness = pickWeakness(runs, { ...opts, ...opts.perSong?.(songId) });
    if (!weakness) continue;
    const better = !best || weakness.evidence > best.weakness.evidence ||
      (weakness.evidence === best.weakness.evidence && prefer.has(songId) && !prefer.has(best.songId));
    if (better) best = { songId, weakness };
  }
  return best;
}
