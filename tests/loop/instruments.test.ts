import { describe, expect, it } from 'vitest';
import type { AnalysedFrame } from '../../src/audio/analyse';
import type { TrackEvent } from '../../src/audio/tracker';
import { INSTRUMENTS, type InstrumentId } from '../../src/song/instruments';
import type { Song } from '../../src/song/types';
import { runOffline, trackOffline } from '../helpers/offline';
import { plannedNotes, renderPerformance, type PlannedNote } from '../helpers/virtualPlayer';

type Onset = Extract<TrackEvent, { type: 'onset' }>;
const IDS: InstrumentId[] = ['soprano', 'alto', 'tenor'];
// 100 bpm, 0.5 s per note: 5/6 of a beat. 0.5 s is 30 frames of 800 samples at 48 kHz (735 at 44.1 kHz).
const BPM = 100;
const BEATS = 0.5 / (60 / BPM);
const HOP: Record<number, number> = { 48000: 800, 44100: 735 };

/** A chromatic scale over the instrument's whole written range. */
function scale(id: InstrumentId): Song {
  const [lo, hi] = INSTRUMENTS[id].range;
  const notes = Array.from({ length: hi - lo + 1 }, (_, k) => ({ midi: lo + k, beat: k * BEATS, beats: BEATS }));
  return { id: `scale-${id}`, title: id, bpm: BPM, notes, timeSig: [4, 4], pickupBeats: 0, keySig: 0, source: 'library', createdAt: 0 };
}

type Run = { plan: PlannedNote[]; frames: AnalysedFrame[]; onsets: Onset[] };
const cache = new Map<string, Run>();
function run(id: InstrumentId, sampleRate = 48000): Run {
  const key = `${id}@${sampleRate}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const song = scale(id);
  const audio = renderPerformance(song, { instrument: id, sampleRate });
  const frames = runOffline(audio, sampleRate, HOP[sampleRate], INSTRUMENTS[id]);
  const onsets = trackOffline(frames, INSTRUMENTS[id].range).filter((e): e is Onset => e.type === 'onset');
  const r = { plan: plannedNotes(song, { instrument: id, sampleRate }), frames, onsets };
  cache.set(key, r);
  return r;
}

/** Mean cents of the frames fully inside a note (30 ms margins) that read the expected pitch. */
function centsOf(frames: AnalysedFrame[], p: PlannedNote, sampleRate: number): number {
  const xs = frames.filter((f) => f.t - 2048 / sampleRate >= p.start + 0.03 && f.t <= p.end - 0.03 && f.midi === p.midi).map((f) => f.cents);
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN;
}

describe('closed loop: every written note per instrument', () => {
  for (const id of IDS) {
    for (const sampleRate of [48000, 44100]) {
      it(`${id} chromatic scale ${INSTRUMENTS[id].range.join('-')} at ${sampleRate} Hz: onsets equal the scale 1:1`, () => {
        const { plan, onsets } = run(id, sampleRate);
        expect(onsets.map((o) => o.midi)).toEqual(plan.map((p) => p.midi));
        plan.forEach((p, k) => expect(Math.abs(onsets[k]!.t - p.start) * 1000, `note ${p.midi}`).toBeLessThanOrEqual(30));
      });
    }
  }
});

describe('gap report', () => {
  it('prints the range edges and frame time per instrument, zero misses', () => {
    const rows: string[] = ['inst     rate   expected detected cents  onsetΔms'];
    let misses = 0;
    for (const id of IDS) {
      for (const sampleRate of [48000, 44100]) {
        const { plan, frames, onsets } = run(id, sampleRate);
        const edge = [...plan.slice(0, 3), ...plan.slice(-3)];
        for (const p of edge) {
          const o = onsets.find((x) => Math.abs(x.t - p.start) <= 0.06);
          if (!o || o.midi !== p.midi) misses++;
          const c = centsOf(frames, p, sampleRate);
          rows.push(
            `${id.padEnd(8)} ${String(sampleRate).padEnd(6)} ${String(p.midi).padEnd(8)} ${String(o?.midi ?? '-').padEnd(8)} ${c.toFixed(2).padStart(5)}  ${o ? ((o.t - p.start) * 1000).toFixed(1) : '-'}`,
          );
        }
      }
    }
    // Frame time: a second timed pass so the first-run JIT warm-up does not land on one instrument.
    const time: string[] = [];
    for (const id of IDS) {
      const audio = renderPerformance(scale(id), { instrument: id });
      runOffline(audio, 48000, 800, INSTRUMENTS[id]);
      const t0 = performance.now();
      const n = runOffline(audio, 48000, 800, INSTRUMENTS[id]).length;
      time.push(`${id} ${(((performance.now() - t0) * 1000) / n).toFixed(1)} µs/frame (${n} frames, 48 kHz)`);
    }
    console.log(`\n${rows.join('\n')}\nanalyseFrame mean time: ${time.join(', ')}\n`);
    expect(misses).toBe(0);
  });
});
