import { afterAll, describe, expect, it } from 'vitest';
import { LIBRARY } from '../../src/library/songs';
import { LEVELS } from '../../src/game/levels';
import { isMastered } from '../../src/progress/evidence';
import { parseMelody } from '../../src/song/notation';
import type { Song } from '../../src/song/types';
import { createStore } from '../../src/storage/store';
import { playOffline } from '../helpers/playOffline';
import { runOffline, trackOffline } from '../helpers/offline';
import { plannedNotes, renderPerformance, type PerformanceOpts } from '../helpers/virtualPlayer';

// Closed loop for the slur detector (progression plan, Task 3). 3 library songs are rendered by the virtual player with
// every second pitch change slurred (slurAt: no gap, no dip, continuous tone) and the others tongued, then run through
// runOffline and the NoteTracker. Truth per pitch change = slurred or tongued as rendered. Detected = the matching onset's
// `slur`. Tongued is rendered as the silent gap (gapMs 15 to 60) or as the 25 ms -10 dB dip (tongueAll).
// Measured numbers: the "Measured" block of the recorder-audio skill and the table this test prints.

const RATE = 48000;
const SONGS = ['jingle-bells', 'nu-tandas-tusen-juleljus', 'ba-ba-vita-lamm'].map((id) => LIBRARY.find((s) => s.id === id)!);

/** Indices of notes that follow an adjacent note of another pitch. */
function pitchChanges(song: Song): number[] {
  const out: number[] = [];
  const s = [...song.notes].sort((a, b) => a.beat - b.beat);
  for (let i = 1; i < s.length; i++) if (s[i]!.midi !== s[i - 1]!.midi && s[i]!.beat <= s[i - 1]!.beat + s[i - 1]!.beats + 1e-6) out.push(i);
  return out;
}

type Cell = { tonguedOk: number; tongued: number; slurredOk: number; slurred: number };

function measure(song: Song, opts: PerformanceOpts, phase = 0): Cell {
  const changes = pitchChanges(song);
  const slurAt = changes.filter((_, k) => k % 2 === 1);
  const o: PerformanceOpts = { ...opts, slurAt };
  const planned = plannedNotes(song, o);
  const onsets = trackOffline(runOffline(renderPerformance(song, { ...o, sampleRate: RATE }).subarray(phase), RATE)).filter((e) => e.type === 'onset');
  const cell: Cell = { tonguedOk: 0, tongued: 0, slurredOk: 0, slurred: 0 };
  for (const i of changes) {
    const p = planned[i]!;
    const e = onsets.find((x) => x.type === 'onset' && x.midi === p.midi && Math.abs(x.t - (p.start - phase / RATE)) < 0.15);
    const detectedSlur = e !== undefined && e.type === 'onset' && e.slur === true;
    if (slurAt.includes(i)) {
      cell.slurred++;
      if (detectedSlur) cell.slurredOk++;
    } else {
      cell.tongued++;
      if (e !== undefined && !detectedSlur) cell.tonguedOk++;
    }
  }
  return cell;
}

const pct = (a: number, b: number): number => (b === 0 ? 100 : (100 * a) / b);
const rows: string[] = [];
const sum = (cs: Cell[]): Cell => cs.reduce((a, c) => ({ tonguedOk: a.tonguedOk + c.tonguedOk, tongued: a.tongued + c.tongued, slurredOk: a.slurredOk + c.slurredOk, slurred: a.slurred + c.slurred }), { tonguedOk: 0, tongued: 0, slurredOk: 0, slurred: 0 });

// Frame phase: the audio starts this many samples late, so frames fall on a different grid. LOOP_SWEEP=1 runs 0/200/400/600 (about 70 s).
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env;
const PHASES = env?.LOOP_SWEEP ? [0, 200, 400, 600] : [0];

/** The tongued floor: a 15 ms gap is shorter than a 16.7 ms frame, so its dip is partly missed (measured below). */
const CASES: { label: string; opts: PerformanceOpts; minTongued: number }[] = [
  { label: 'dip 25 ms/-10 dB', opts: { tongueAll: true }, minTongued: 90 },
  { label: 'gap 15 ms', opts: { gapMs: 15 }, minTongued: 65 },
  { label: 'gap 30 ms', opts: { gapMs: 30 }, minTongued: 90 },
  { label: 'gap 45 ms', opts: { gapMs: 45 }, minTongued: 90 },
  { label: 'gap 60 ms', opts: { gapMs: 60 }, minTongued: 90 },
];
const TEMPOS = [0.7, 1, 1.4];

describe('slur detector: closed loop (confusion over 3 songs)', () => {
  for (const c of CASES) {
    for (const tempo of TEMPOS) {
      it(`${c.label}, tempo ${tempo}: slurred >= 90 %, tongued >= ${c.minTongued} %`, () => {
        const t = sum(PHASES.flatMap((ph) => SONGS.map((s) => measure(s, { ...c.opts, tempo }, ph))));
        rows.push(`${c.label.padEnd(18)} tempo ${tempo.toFixed(1)}  tongued ${t.tonguedOk}/${t.tongued} (${pct(t.tonguedOk, t.tongued).toFixed(1)} %)  slurred ${t.slurredOk}/${t.slurred} (${pct(t.slurredOk, t.slurred).toFixed(1)} %)`);
        expect(t.tongued).toBeGreaterThan(20 * PHASES.length);
        expect(t.slurred).toBeGreaterThan(20 * PHASES.length);
        expect(pct(t.tonguedOk, t.tongued), 'tongued').toBeGreaterThanOrEqual(c.minTongued);
        expect(pct(t.slurredOk, t.slurred), 'slurred').toBeGreaterThanOrEqual(90);
      }, 60_000);
    }
  }
  afterAll(() => console.log(`\nSlur detector confusion (detected vs rendered, pitch changes of 3 songs)\n${rows.join('\n')}`));
});

describe('T4 evidence: closed loop', () => {
  const src = 'G4:1 A4:1 ~B4:1 A4:1 G4:1 ~A4:1 B4:1 ~A4:1 G4:1 A4:1 ~B4:1 A4:2';
  const song: Song = { id: 'loop-T4', title: 'T4', bpm: 80, notes: parseMelody(src), timeSig: [4, 4], pickupBeats: 0, keySig: 0, source: 'library', createdAt: 0 };
  const slurAt = song.notes.flatMap((n, i) => (n.slur ? [i] : []));
  const level = 'medium';
  const tempo = LEVELS[level].tempo;
  function evidence(opts: PerformanceOpts): { mastered: boolean; n: number; hits: number } {
    const run = playOffline(song, renderPerformance(song, { tempo, ...opts, sampleRate: RATE }), RATE, 'playalong', level);
    const store = createStore(null);
    for (const date of ['2026-12-01', '2026-12-02']) {
      for (let k = 0; k < 4; k++) store.recordSkillRun(song, run.stats, { mode: 'playalong', level, tempo, stars: run.stars, listened: false, date });
    }
    const ev = store.getProgression().evidence.T4;
    return { mastered: isMastered(ev), n: ev?.n ?? 0, hits: ev ? [...ev.recent].filter((c) => c === '1').length : 0 };
  }
  it('slurred as marked is mastered, tongued every note is not', () => {
    const clean = evidence({ slurAt });
    const removed = evidence({ tongueAll: true });
    console.log(`T4 clean ${clean.hits}/${clean.n} mastered ${clean.mastered}; tongueAll ${removed.hits}/${removed.n} mastered ${removed.mastered}`);
    expect(clean.n).toBeGreaterThanOrEqual(8);
    expect(clean.mastered).toBe(true);
    expect(removed.mastered).toBe(false);
  }, 60_000);
});

/** FNV-1a over 32-bit words, as 8 hex digits. */
function fnv1a(words: Uint32Array): string {
  let h = 0x811c9dc5;
  for (const w of words) h = Math.imul(h ^ w, 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}

describe('virtual player defaults', () => {
  it('a render without tongueAll or slurAt is byte-identical to the one before the options existed', () => {
    // FNV-1a of the Float32 bits (sha256 94adac70...41a6 of the same bytes), rendered with the pre-Task-3 virtualPlayer.ts (2026-12-01) and the same options.
    const song = SONGS[0]!;
    const buf = renderPerformance(song, { seed: 3, jitterMs: 10, mergeRepeats: true, gapMs: 30, attackNoise: 0.2 });
    expect(fnv1a(new Uint32Array(buf.buffer))).toBe('9b34d6c7');
  });
});
