import { describe, expect, it } from 'vitest';
import { ECHO_RUNGS, EchoRun, nextRung } from '../../src/progress/echo';
import { pickCards } from '../../src/progress/cards';
import {
  ECHO_ITEMS, SWEEP_S, echoPassed, SightRun, SweepRun, applyPlacement, heardNotes, place, recordEchoItem, recordSight, sightSong, tuneSong,
  type PlacementResult,
} from '../../src/progress/placement';
import { pitchNodes } from '../../src/progress/evidence';
import { STATIONS, stationExercises } from '../../src/progress/stations';
import type { SkillId } from '../../src/progress/skills';
import { LEVELS } from '../../src/game/levels';
import { LIBRARY } from '../../src/library/songs';
import { SOPRANO } from '../../src/song/instruments';
import type { Song } from '../../src/song/types';
import { createStore } from '../../src/storage/store';
import { runOffline } from '../helpers/offline';
import { renderAs, type PlayerModel } from '../helpers/playerModel';
import { LEAD_S } from '../helpers/virtualPlayer';

// Closed loop for Explorer placement (progression plan, Task 7). A virtual player (a PlayerModel) plays all four steps
// through the classes and functions the placement screen calls: SweepRun, EchoRun + recordEchoItem, tuneSong + heardNotes,
// sightSong + SightRun + recordSight, then applyPlacement and pickCards.

const RATE = 48000;
const DATE = '2026-12-01';
const ALL_N: SkillId[] = ['N1', 'N2', 'N3', 'N4', 'N5', 'N6', 'N7', 'N8', 'N9', 'N10', 'N11', 'N12', 'N13'];
const STATION_10: SkillId[] = [...new Set(STATIONS.filter((s) => s.n <= 10).flatMap((s) => s.done))];
const song = (id: string): Song => LIBRARY.find((s) => s.id === id)!;

const MODELS: { name: string; model: PlayerModel; tune: Song; station?: number }[] = [
  { name: 'beginner', model: { knows: ['N1', 'R1', 'T1'] }, tune: stationExercises(1)[0]!, station: 2 },
  { name: 'station-10 child', model: { knows: STATION_10 }, tune: song('vinden-gar-i-traden'), station: 11 },
  {
    name: 'by-ear parent',
    model: { knows: [...ALL_N.filter((n) => n !== 'N8' && n !== 'N9'), 'R1', 'R2', 'R3', 'M1', 'E1'] },
    tune: song('blinka-lilla-stjarna'),
  },
];

/** The first notes of a tune that fit in `seconds`. */
function firstSeconds(s: Song, seconds: number): Song {
  return { ...s, notes: s.notes.filter((n) => ((n.beat + n.beats) * 60) / s.bpm <= seconds) };
}

/** A chromatic sweep from one attempt below to one attempt above what the model plays. Pitches that belong to no node are left out. */
function sweepSong(model: PlayerModel): Song {
  const pitches = Array.from({ length: 27 }, (_, i) => 60 + i).filter((m) => pitchNodes(m).length > 0);
  const playable = pitches.filter((m) => pitchNodes(m).every((id) => model.knows.includes(id)));
  const lo = pitches[Math.max(0, pitches.indexOf(Math.min(...playable)) - 1)]!;
  const hi = pitches[Math.min(pitches.length - 1, pitches.indexOf(Math.max(...playable)) + 1)]!;
  const swept = pitches.filter((m) => m >= lo && m <= hi);
  return {
    id: 'sweep', title: 'Sweep', bpm: 120, notes: swept.map((midi, i) => ({ midi, beat: i, beats: 1 })),
    timeSig: [4, 4], pickupBeats: 0, keySig: 0, source: 'library', createdAt: 0,
  };
}

type Run = { result: PlacementResult; seconds: number; table: string };

function runPlacement(model: PlayerModel, tune: Song, store: ReturnType<typeof createStore>): Run {
  let seconds = 0;
  // 1. Range sweep
  const sweep = sweepSong(model);
  const sweepRun = new SweepRun(SOPRANO);
  for (const f of runOffline(renderAs(model, sweep, 1, { sampleRate: RATE }), RATE)) {
    if (sweepRun.expired(f.t)) break;
    sweepRun.push(f);
  }
  const range = sweepRun.result();
  seconds += SWEEP_S;
  // 2. Echo ladder
  const echo: PlacementResult['echo'] = [];
  let rung = 0;
  for (let i = 0; i < ECHO_ITEMS; i++) {
    const item = ECHO_RUNGS[rung]!.make(i + 1);
    const run = new EchoRun(item, SOPRANO);
    for (const f of runOffline(renderAs(model, item, 1, { sampleRate: RATE }), RATE)) {
      run.push(f);
      if (run.done || run.expired(f.t)) break;
    }
    recordEchoItem(store, run, 0, DATE);
    const ok = echoPassed(run);
    echo.push({ rung, ok });
    seconds += (item.notes.at(-1)!.beat + item.notes.at(-1)!.beats) * (60 / item.bpm) + Math.max(run.elapsedS, 0);
    rung = nextRung(rung, ok);
  }
  // 3. A tune the player knows
  const tuneAudio = renderAs(model, firstSeconds(tune, 35), 1, { sampleRate: RATE });
  const recorded = tuneSong(runOffline(tuneAudio, RATE), SOPRANO.range);
  const heard = recorded ? heardNotes(recorded) : [];
  seconds += Math.min(TUNE_S_CAP, tuneAudio.length / RATE);
  // 4. Sight-read
  const sofar = place({ range, echo, heard, sight: null }).credited;
  const read = sightSong(sofar);
  const sightRun = new SightRun(read, SOPRANO, LEAD_S);
  const sightAudio = renderAs(model, read, 1, { tempo: LEVELS.easy.tempo, sampleRate: RATE });
  let last = 0;
  for (const f of runOffline(sightAudio, RATE)) {
    sightRun.push(f);
    last = f.t;
    if (sightRun.done(f.t)) break;
  }
  const sight = recordSight(store, sightRun, 0, DATE);
  seconds += last;
  const result: PlacementResult = { range, echo, heard, sight };
  const table = `range ${range?.low}-${range?.high}; echo ${echo.map((e) => `${e.rung}${e.ok ? '+' : '-'}`).join(' ')}; heard ${heard.join(',')}; sight ${read.id} ${sight ? `${Math.round(sight.hitRate * 100)}% hit ${Math.round(sight.onTimeRate * 100)}% on time` : 'none'}`;
  return { result, seconds, table };
}
const TUNE_S_CAP = 45;

describe('Explorer placement: closed loop', () => {
  const rows: string[] = [];
  for (const m of MODELS) {
    it(`${m.name}: four steps through the screen's code`, () => {
      const store = createStore(null);
      const { result, seconds, table } = runPlacement(m.model, m.tune, store);
      const placed = applyPlacement(store, result);
      const cards = pickCards(store.getProgression(), LIBRARY);
      rows.push(`${m.name.padEnd(17)} station ${String(placed.station).padEnd(2)} (expected ${m.station ?? 'not asserted'}), ${Math.round(seconds)} s\n    ${table}\n    credited ${placed.credited.sort().join(' ')}\n    cards ${cards.map((c) => c.node).join(' ')}`);
      expect(seconds).toBeLessThanOrEqual(200);
      if (m.station !== undefined) expect(placed.station).toBe(m.station);
      expect(store.getProgression().placed).toBe(true);
      if (m.name === 'by-ear parent') {
        const nodes = cards.map((c) => c.node);
        expect(nodes.some((n) => n === 'N8' || n === 'N9')).toBe(true);
        // Review Focus 3 names R4 or E2. Per-node credit withholds R5 (its sixteenths were late), and R5 then outranks R4
        // (same depth, R5 has sight-read evidence), so a rhythm gap the parent lacks is R4 or R5.
        expect(nodes.some((n) => n === 'R4' || n === 'R5' || n === 'E2')).toBe(true);
        // R1 is shown: its one late note is the R7 syncopation, charged to R7. Not station 1.
        expect(placed.credited).toContain('R1');
        expect(placed.credited).not.toContain('R5');
        expect(placed.station).toBeGreaterThan(1);
        expect(placed.credited).not.toContain('N8');
        expect(placed.credited).not.toContain('N9');
      }
      if (m.name === 'beginner') {
        expect(placed.credited).toContain('N1');
        for (const id of ['N2', 'N3', 'N5', 'N11'] as SkillId[]) expect(placed.credited).not.toContain(id);
      }
    }, 240_000);
  }
  it('prints the placement table', () => {
    console.log(`\nPlacement table\n${rows.join('\n')}`);
    expect(rows.length).toBe(MODELS.length);
  });

  it('a skipped placement credits nothing and marks nothing but the check', () => {
    const store = createStore(null);
    const placed = applyPlacement(store, { range: null, echo: [], heard: [], sight: null });
    expect(placed.credited).toEqual([]);
    expect(store.getProgression().credited).toEqual({});
    expect(store.getProgression().evidence).toEqual({});
  });

  it('silence in every step records no evidence and credits nothing', () => {
    const store = createStore(null);
    const quiet = new Float32Array(RATE * 4);
    const frames = runOffline(quiet, RATE);
    const sweep = new SweepRun(SOPRANO);
    for (const f of frames) sweep.push(f);
    const item = ECHO_RUNGS[0]!.make(1);
    const run = new EchoRun(item, SOPRANO);
    for (const f of frames) run.push(f);
    recordEchoItem(store, run, 0, DATE);
    const read = sightSong([]);
    const sightRun = new SightRun(read, SOPRANO, LEAD_S);
    for (const f of frames) sightRun.push(f);
    const sight = recordSight(store, sightRun, 0, DATE);
    expect(sweep.result()).toBeNull();
    expect(sight).toBeNull();
    expect(store.getProgression().evidence).toEqual({});
    expect(place({ range: null, echo: [{ rung: 0, ok: run.ok }], heard: [], sight }).credited).toEqual([]);
  });
});
