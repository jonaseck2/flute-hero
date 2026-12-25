import { describe, expect, it } from 'vitest';
import { LIBRARY } from '../../src/library/songs';
import type { Song } from '../../src/song/types';
import { SOPRANO } from '../../src/song/instruments';
import { segment } from '../../src/record/segment';
import { estimateBpm } from '../../src/record/quantize';
import { renderPerformance, type PerformanceOpts } from '../helpers/virtualPlayer';
import { runOffline } from '../helpers/offline';

// Two phones recording one person's take picked 155 and 90 bpm (2026-12-01). A person's tempo
// drifts a few per cent, and the old estimator let that drift choose between unrelated tempos.
// Each song is played twice by the virtual player, as a person would: drifting tempo, jittered onsets.
const IDS = ['british-grenadiers', 'jingle-bells', 'oh-susanna', 'nu-tandas-tusen-juleljus', 'var-tupp-ar-dod'];
const TAKES: PerformanceOpts[] = [
  { driftPct: 5, driftPeriodS: 10, jitterMs: 25, seed: 1 },
  { driftPct: 5, driftPeriodS: 14, jitterMs: 25, seed: 2 },
];

function recordedBpm(song: Song, opts: PerformanceOpts): number {
  const take: Song = { ...song, notes: song.notes.slice(0, 40) };
  const frames = runOffline(renderPerformance(take, opts), 48000);
  const raws = segment(frames, { range: SOPRANO.range });
  const t0 = raws[0]?.t ?? 0;
  return estimateBpm(raws.map((r) => ({ ...r, t: r.t - t0 })));
}

const near = (a: number, b: number, tol: number) => Math.abs(a / b - 1) <= tol;

describe('recording: two humanised takes of one song get one tempo', () => {
  for (const id of IDS) {
    it(id, () => {
      const song = LIBRARY.find((s) => s.id === id) as Song;
      const [a, b] = TAKES.map((o) => recordedBpm(song, o)) as [number, number];
      console.log(`${id}: written ${song.bpm} bpm, takes ${a} and ${b}`);
      expect(near(a, b, 0.05), `takes ${a} and ${b}`).toBe(true);
      expect([song.bpm, song.bpm * 2, song.bpm / 2].some((c) => near(a, c, 0.08)), `take ${a} vs written ${song.bpm}`).toBe(true);
    });
  }
});
