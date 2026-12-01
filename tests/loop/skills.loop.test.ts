import { afterAll, describe, expect, it } from 'vitest';
import { LEVELS, type Level } from '../../src/game/levels';
import { isMastered } from '../../src/progress/evidence';
import type { SkillId } from '../../src/progress/skills';
import { parseMelody } from '../../src/song/notation';
import type { Song } from '../../src/song/types';
import { createStore } from '../../src/storage/store';
import { applyRemoval } from '../helpers/playerModel';
import { playOffline } from '../helpers/playOffline';
import { renderPerformance, type PerformanceOpts } from '../helpers/virtualPlayer';

// Closed loop per skill node (progression plan, Task 2). Each row is a small song that gives at least one occurrence
// of the node per run. The virtual player renders it clean and with the node's removal (the spec's "Removal in render",
// applied by the same applyRemoval that renderAs uses). Both go through playOffline in Play-along (Medium, or the
// level named in the row), and the run is recorded through store.recordSkillRun on 2 dates, 4 times per date.
// One playOffline per condition is replayed 8 times: the render is deterministic, so a second run would give the same stats.
// T4 (slurs): the clean render slurs the notes the score marks with ~ (slurAt); the removal tongues every note (tongueAll).
// E1 and E2 have unit tests in tests/progress/evidence.test.ts.

const RATE = 48000;
const DATES = ['2026-12-01', '2026-12-02'];
const RUNS_PER_DATE = 4;

type Row = {
  id: SkillId; src: string; timeSig?: Song['timeSig']; pickup?: number; keySig?: number;
  clean?: Level; removed?: Level; custom?: PerformanceOpts;
};
const ROWS: Row[] = [
  { id: 'N1', src: 'G4:1 B4:1 A4:1 B4:1 G4:1 B4:1 A4:1 B4:1' },
  { id: 'N2', src: 'G4:1 C5:1 A4:1 C5:1 G4:1 C5:1 A4:1 C5:2' },
  { id: 'N3', src: 'G4:1 D5:1 A4:1 D5:1 G4:1 D5:1 A4:1 D5:2' },
  { id: 'N4', src: 'G4:1 E4:1 A4:1 E4:1 G4:1 E4:1 A4:1 E4:2' },
  { id: 'N5', src: 'G4:1 D4:1 A4:1 D4:1 G4:1 D4:1 A4:1 D4:2' },
  { id: 'N6', src: 'G4:1 C4:1 A4:1 C4:1 G4:1 C4:1 A4:1 C4:2' },
  { id: 'N7', src: 'G4:1 F#4:1 A4:1 F#4:1 G4:1 F#4:1 A4:1 F#4:2' },
  { id: 'N8', src: 'G4:1 F4:1 A4:1 F4:1 G4:1 F4:1 A4:1 F4:2' },
  { id: 'N9', src: 'G4:1 Bb4:1 A4:1 Bb4:1 G4:1 Bb4:1 A4:1 Bb4:2' },
  { id: 'N10', src: 'G4:1 C#5:1 A4:1 C#5:1 G4:1 C#5:1 A4:1 C#5:2' },
  { id: 'N11', src: 'G4:1 E5:1 A4:1 E5:1 G4:1 E5:1 A4:1 E5:2' },
  { id: 'N12', src: 'G4:1 F5:1 A4:1 G5:1 G4:1 F5:1 A4:1 G5:2' },
  { id: 'N13', src: 'G4:1 A5:1 A4:1 A5:1 G4:1 A5:1 A4:1 A5:2' },
  { id: 'T1', src: 'G4:1 G4:1 A4:1 A4:1 B4:1 B4:1 A4:1 A4:1' },
  { id: 'T2', src: 'G4:1 A4:1 B4:1 A4:1 G4:1 A4:1 B4:1 G4:2' },
  { id: 'T3', src: 'G4:1 E4:1 G4:1 D4:1 A4:1 C4:1 G4:2' },
  { id: 'T4', src: 'G4:1 A4:1 ~B4:1 A4:1 G4:1 ~A4:1 B4:1 ~A4:1 G4:1 A4:1 ~B4:1 A4:2' },
  { id: 'T5', src: 'G4:1 D5:1 G4:1 E5:1 A4:1 D5:1 C5:1 E5:1 G4:2' },
  { id: 'R1', src: 'G4:1 A4:1 B4:1 A4:1 G4:2 A4:1 B4:1 G4:2' },
  { id: 'R2', src: 'G4:0.5 A4:0.5 B4:0.5 A4:0.5 G4:0.5 A4:0.5 B4:0.5 A4:0.5 G4:2' },
  { id: 'R3', src: 'G4:1 A4:1 B4:1 A4:1 G4:2', pickup: 1 },
  { id: 'R4', src: 'G4:1.5 A4:0.5 B4:1.5 A4:0.5 G4:1.5 A4:0.5 B4:1.5 A4:0.5 G4:2' },
  { id: 'R5', src: 'G4:0.25 A4:0.25 B4:0.25 A4:0.25 G4:0.25 A4:0.25 B4:0.25 A4:0.25 G4:2' },
  { id: 'R6', src: 'G4:0.75 A4:0.25 B4:0.75 A4:0.25 G4:0.75 A4:0.25 B4:0.75 A4:0.25 G4:2' },
  { id: 'R7', src: 'G4:0.5 A4:1 G4:1 B4:1 A4:1 G4:1 B4:1 A4:0.5' },
  { id: 'M1', src: 'G4:1 A4:1 B4:1 A4:1 G4:1 A4:1 B4:2', timeSig: [3, 4], custom: { lateMs: 200 } },
  { id: 'M2', src: 'G4:1 A4:0.5 B4:1 A4:0.5 G4:1 A4:0.5 B4:1 A4:0.5', timeSig: [6, 8] },
  { id: 'K1', src: 'G4:1 F#4:1 A4:1 F#4:1 G4:1 F#4:1 A4:1 F#4:1', keySig: 1 },
  { id: 'P1', src: 'G4:1 A4:1 B4:1 A4:1 G4:2', clean: 'hard', removed: 'easy' },
];

const build = (r: Row): Song => ({
  id: `loop-${r.id}`, title: r.id, bpm: 80, notes: parseMelody(r.src), timeSig: r.timeSig ?? [4, 4], pickupBeats: r.pickup ?? 0, keySig: r.keySig ?? 0,
  source: 'library', createdAt: 0,
});

/** One condition: play once, record 8 runs on 2 dates, read the node's evidence. */
function measure(r: Row, removed: boolean): { mastered: boolean; n: number; hitPct: number | null } {
  const song = build(r);
  const level = (removed ? r.removed : r.clean) ?? 'medium';
  const tempo = LEVELS[level].tempo;
  const marked = song.notes.flatMap((n, i) => (n.slur ? [i] : []));
  const opts: PerformanceOpts = { tempo, ...(removed ? r.custom : {}), ...(removed ? {} : { slurAt: marked }) };
  if (removed && !r.custom) applyRemoval(r.id, song, opts, 60 / (song.bpm * tempo));
  if (removed && r.removed) opts.tempo = tempo; // P1: the removal is the slower level
  const run = playOffline(song, renderPerformance(song, { ...opts, sampleRate: RATE }), RATE, 'playalong', level);
  const store = createStore(null);
  for (const date of DATES) {
    for (let k = 0; k < RUNS_PER_DATE; k++) {
      // P1 needs 3 stars on 2 songs: the same render is recorded under two song ids.
      store.recordSkillRun(r.id === 'P1' && k % 2 ? { ...song, id: `${song.id}-b` } : song, run.stats, { mode: 'playalong', level, tempo, stars: run.stars, listened: false, date });
    }
  }
  const ev = store.getProgression().evidence[r.id];
  const ones = ev ? [...ev.recent].filter((c) => c === '1').length : 0;
  return { mastered: isMastered(ev), n: ev?.n ?? 0, hitPct: ev && ev.recent.length > 0 ? Math.round((100 * ones) / ev.recent.length) : null };
}

const table: string[] = [];
const unmoved: SkillId[] = [];
describe('skill evidence: closed loop per node (Play-along, 2 dates)', () => {
  for (const r of ROWS) {
    it(`${r.id}: clean render is mastered, the removal is not`, () => {
      const clean = measure(r, false);
      const rem = measure(r, true);
      const pct = (v: number | null): string => (v === null ? 'none' : `${v}%`);
      table.push(`${r.id.padEnd(4)} clean ${pct(clean.hitPct).padStart(5)} (n=${clean.n})  removed ${pct(rem.hitPct).padStart(5)} (n=${rem.n})  expected mastered / not`
        + `  got ${clean.mastered ? 'mastered' : 'not'} / ${rem.mastered ? 'mastered' : 'not'}`);
      if (!(clean.mastered && !rem.mastered)) unmoved.push(r.id);
      expect(clean.n, `${r.id} occurrences, clean`).toBeGreaterThanOrEqual(8);
      expect(clean.mastered, `${r.id} clean`).toBe(true);
      expect(rem.mastered, `${r.id} removed`).toBe(false);
    }, 60_000);
  }
  it('squeak blind spot: a squeak on written 78+ (F#5 to A5) is not flagged (tracker row 49)', () => {
    // The virtual squeak jumps an octave. From F#5 up it lands above the tracker's 2600 Hz limit, so the detector sees
    // a clean first-try note. This pins that outcome: when the detector learns to see it, this test fails and
    // N12 / N13 evidence can use squeaks again (then drop SQUEAK_BLIND_FROM in tests/helpers/playerModel.ts).
    const song = build({ id: 'N13', src: 'G4:1 F#5:1 A4:1 G5:1 G4:1 A5:1 A4:1 A5:2' });
    const tempo = LEVELS.medium.tempo;
    const squeakAt = [1, 3, 5, 7];
    const run = playOffline(song, renderPerformance(song, { tempo, squeakAt, sampleRate: RATE }), RATE, 'playalong', 'medium');
    const flagged = squeakAt.map((i) => run.stats[i]!.squeak === true);
    const outcome = `squeaks on F#5 G5 A5 A5 flagged: ${flagged.map((f) => (f ? 'yes' : 'no')).join(' ')}`;
    table.push(`SQK  ${outcome} (expected all yes; blind spot, tracker row 49)`);
    expect(flagged).toEqual([false, false, false, false]);
  }, 60_000);
  afterAll(() => {
    console.log(`\nNode gap table (detected vs expected)\n${table.join('\n')}\nNodes whose removal did not move the evidence: ${unmoved.length ? unmoved.join(', ') : 'none'}`);
  });
});
