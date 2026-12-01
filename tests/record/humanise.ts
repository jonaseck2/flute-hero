import type { Note } from '../../src/song/types';
import type { RawNote } from '../../src/record/segment';
import { mulberry32 } from '../helpers/tone';

/** How a person plays, not a sequencer: slow tempo drift, onset jitter, rushed short notes. */
export type Humanise = { driftPct: number; driftPeriodS: number; jitterMs: number; rushMs: number; seed: number };
export const HUMAN: Omit<Humanise, 'seed'> = { driftPct: 6, driftPeriodS: 12, jitterMs: 30, rushMs: 20 };

/** Raw notes of a humanised take, contiguous (legato), starting at 1.5 s. */
export function humanRaws(notes: Note[], bpm: number, h: Humanise): RawNote[] {
  const rnd = mulberry32(h.seed);
  const phase = rnd() * 2 * Math.PI;
  // Integrate a drifting tempo: local spb = base * (1 + drift * sin(...)).
  const base = 60 / bpm;
  const timeOf = (beat: number): number => {
    let t = 0;
    const step = 0.05;
    for (let b = 0; b < beat - 1e-9; b += step) {
      const db = Math.min(step, beat - b);
      t += db * base * (1 + (h.driftPct / 100) * Math.sin(phase + (2 * Math.PI * t) / h.driftPeriodS));
    }
    return t;
  };
  const onsets = notes.map((n, i) => {
    const prev = notes[i - 1];
    const rush = prev && prev.beats <= 0.5 ? -h.rushMs / 1000 : 0;
    return timeOf(n.beat) + rush + (rnd() * 2 - 1) * (h.jitterMs / 1000);
  });
  for (let i = 1; i < onsets.length; i++) onsets[i] = Math.max(onsets[i]!, onsets[i - 1]! + 0.06);
  return notes.map((n, i) => {
    const end = i + 1 < notes.length ? onsets[i + 1]! : timeOf(n.beat + n.beats);
    return { midi: n.midi, t: onsets[i]! + 1.5, dur: Math.max(0.05, end - onsets[i]! - 0.015) };
  });
}
