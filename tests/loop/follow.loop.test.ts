import { describe, expect, it } from 'vitest';
import { LIBRARY } from '../../src/library/songs';
import type { Song } from '../../src/song/types';
import { LEVELS } from '../../src/game/levels';
import { SongClock } from '../../src/game/songClock';
import { renderPerformance, type PerformanceOpts } from '../helpers/virtualPlayer';
import { playOffline } from '../helpers/playOffline';
import { latencyAfterRun } from '../../src/game/progress';

// Play along follows the player's speed (2026-12-01): a child plays a known song faster than Hard's
// 100 % and a new song slower than Easy's 70 %. The virtual player plays through the real
// RunToneLog / PlayAlong path with a SongClock in the loop, always starting from the Easy tempo.
const IDS = ['jingle-bells', 'oh-susanna', 'skye-boat-song'];
const START = LEVELS.easy.tempo;
const NOTES = 40;

/** The clock with (time, rate) recorded after every onset. */
class TracedClock extends SongClock {
  trace: [number, number][] = [];
  override onOnset(midi: number, t: number): void {
    super.onOnset(midi, t);
    this.trace.push([t, this.rate()]);
  }
}

const CASES: { name: string; opts: PerformanceOpts; player: (t: number) => number; after: number }[] = [
  { name: 'slow 0.55', opts: { tempo: 0.55, jitterMs: 25, tongueAll: true, seed: 1 }, player: () => 0.55, after: 8 },
  { name: 'fast 1.3', opts: { tempo: 1.3, jitterMs: 25, tongueAll: true, seed: 2 }, player: () => 1.3, after: 8 },
  { name: 'fast 1.45', opts: { tempo: 1.45, jitterMs: 25, tongueAll: true, seed: 3 }, player: () => 1.45, after: 12 },
  { name: 'drift 1.0', opts: { tempo: 1, driftPct: 5, driftPeriodS: 12, jitterMs: 25, tongueAll: true, seed: 4 }, player: (t) => 1 / (1 + 0.05 * Math.sin((2 * Math.PI * t) / 12)), after: 8 },
];

function run(song: Song, c: (typeof CASES)[number], follow: boolean) {
  const take: Song = { ...song, notes: song.notes.slice(0, NOTES) };
  const audio = renderPerformance(take, { ...c.opts, sampleRate: 48000 });
  const clock = new TracedClock(take, START, START, follow);
  const out = playOffline(take, audio, 48000, 'playalong', 'easy', clock);
  const tail = clock.trace.slice(c.after);
  const errs = tail.map(([t, r]) => r / c.player(t) - 1);
  const mean = errs.reduce((a, b) => a + b, 0) / errs.length;
  return { ...out, mean: Math.abs(mean), max: Math.max(...errs.map(Math.abs)), rate: clock.rate() };
}

describe('closed loop: the song clock follows the virtual player', () => {
  for (const id of IDS) {
    for (const c of CASES) {
      it(`${id}, ${c.name}`, () => {
        const song = LIBRARY.find((s) => s.id === id) as Song;
        const r = run(song, c, true);
        console.log(`${id.padEnd(20)} ${c.name.padEnd(10)} rate error after note ${String(c.after).padStart(2)}: mean ${(r.mean * 100).toFixed(1).padStart(4)} % max ${(r.max * 100).toFixed(1).padStart(4)} %  final ${r.rate.toFixed(2)}  stars ${r.stars}  wrong ${r.wrong}  firstTry ${r.result.firstTry}/${r.result.total}`);
        expect(r.mean, 'mean clock rate vs player').toBeLessThanOrEqual(0.05);
        expect(r.max, 'worst clock rate vs player').toBeLessThanOrEqual(0.1);
        expect(r.stars).toBeGreaterThanOrEqual(2);
        expect(r.wrong).toBe(0);
      });
    }
  }
  it('guard: with Follow off the fast 1.3 case falls below 2 stars', () => {
    const song = LIBRARY.find((s) => s.id === IDS[0]) as Song;
    const r = run(song, CASES[1]!, false);
    console.log(`guard follow off, ${IDS[0]}, 1.3: stars ${r.stars}  wrong ${r.wrong}`);
    expect(r.stars).toBeLessThan(2);
  });

  // Ruling 2026-12-01: with Follow on, timing grades measure steadiness. The clock follows the player, so a
  // constant lag is absorbed like microphone delay (a +150 ms constant lag grades 39/40 Perfect, Follow off 0/40).
  // What must still cost grades is unsteady timing: ±120 ms jitter against ±15 ms, same song and tempo.
  it('steadiness: an unsteady player gets clearly fewer Perfects than a steady one (Medium)', () => {
    const song = LIBRARY.find((s) => s.id === IDS[0]) as Song;
    const take: Song = { ...song, notes: song.notes.slice(0, NOTES) };
    const share = (jitterMs: number): number => {
      const audio = renderPerformance(take, { tempo: START, jitterMs, tongueAll: true, seed: 5, sampleRate: 48000 });
      const out = playOffline(take, audio, 48000, 'playalong', 'medium', new SongClock(take, LEVELS.medium.tempo, START, true));
      const hits = out.grades.filter((g) => g !== null);
      return hits.filter((g) => g === 'perfect').length / Math.max(1, hits.length);
    };
    const steady = share(15);
    const unsteady = share(120);
    console.log(`steadiness, medium: Perfect share steady ${(steady * 100).toFixed(0)} %, unsteady ${(unsteady * 100).toFixed(0)} %`);
    expect(steady).toBeGreaterThanOrEqual(0.8);
    expect(unsteady).toBeLessThanOrEqual(steady - 0.3);
  });
});

// Latency units (review 2026-12-01): the microphone delay is wall time. With Follow off the clock rate equals the
// nominal tempo, so dts stay wall milliseconds. With Follow on they are song time and must not train the setting.
describe('closed loop: latency under a followed clock', () => {
  const song = LIBRARY.find((s) => s.id === IDS[0]) as Song;
  const take: Song = { ...song, notes: song.notes.slice(0, 20) };
  const median = (a: number[]): number => [...a].sort((x, y) => x - y)[a.length >> 1]!;
  const dts = (rate: number, follow: boolean, latencyMs: number, lateMs: number): number[] => {
    const audio = renderPerformance(take, { tempo: rate, lateMs, tongueAll: true, seed: 7, sampleRate: 48000 });
    return playOffline(take, audio, 48000, 'playalong', 'easy', new SongClock(take, START, rate, follow), latencyMs).dts;
  };
  // The tracker adds a fixed onset delay, so the effect of the 100 ms is read as a difference to a punctual player.
  it('Follow off: +100 ms of wall lateness moves the median dt by 100 ms, with or without a stored latency', () => {
    for (const L of [0, 40]) {
      const shift = median(dts(START, false, L, 100)) - median(dts(START, false, L, 0));
      console.log(`latency ${L} ms, follow off: dt moves ${shift.toFixed(0)} ms for 100 ms of lateness`);
      expect(Math.abs(shift - 100)).toBeLessThan(8);
      // dts are reported before the latency correction, so the stored latency does not change them.
      expect(Math.abs(median(dts(START, false, L, 100)) - median(dts(START, false, 0, 100)))).toBeLessThan(5);
    }
  });
  it('Follow on at 1.0 against a 0.7 nominal tempo: the clock absorbs the lateness, so dts no longer measure the microphone and the run stays out of latency learning', () => {
    const late = dts(1.0, true, 40, 100);
    const shift = median(late) - median(dts(1.0, true, 40, 0));
    console.log(`follow on 1.0 / nominal 0.7: dt moves ${shift.toFixed(0)} ms for 100 ms of lateness`);
    expect(shift).toBeLessThan(50);
    expect(latencyAfterRun(40, late, true)).toBe(40);
    expect(latencyAfterRun(40, late, false)).not.toBe(40);
  });
});
