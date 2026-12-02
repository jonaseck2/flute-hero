import { describe, expect, it } from 'vitest';
import { createTuner, noteName, type TunerState } from '../../src/game/tunerModel';
import type { Song } from '../../src/song/types';
import { runOffline } from '../helpers/offline';
import { LEAD_S, renderPerformance, type PerformanceOpts } from '../helpers/virtualPlayer';

const RATE = 48000;
const HOLD_S = 1.2;
const NOTES: [number, string][] = [[79, 'G5'], [83, 'B5'], [86, 'D6'], [81, 'A5'], [84, 'C6']];
const OFFSETS = [-40, -20, 0, 20, 40];

/** Renders one held written note, pushes every frame and reads the state 50 ms before the note ends. */
function held(midi: number, opts: PerformanceOpts): TunerState {
  const song: Song = { id: 't', title: 't', bpm: 60, notes: [{ midi, beat: 0, beats: HOLD_S }], timeSig: [4, 4], pickupBeats: 0, keySig: 0, source: 'library', createdAt: 0 };
  const tuner = createTuner({ writtenOffset: 12 });
  let state: TunerState | null = null;
  for (const f of runOffline(renderPerformance(song, opts), RATE)) {
    const s = tuner.push(f);
    if (f.t <= LEAD_S + HOLD_S - 0.05) state = s;
  }
  if (!state) throw new Error('no frames');
  return state;
}

describe('tuner closed loop', () => {
  it('reports the rendered cents offset within 2 cents and the written note name', () => {
    const rows: string[] = ['written | offset | reported | error', '--------|--------|----------|------'];
    let max = 0;
    for (const [midi, name] of NOTES) {
      for (const offset of OFFSETS) {
        const s = held(midi, { centsOffset: offset });
        const err = s.cents - offset;
        max = Math.max(max, Math.abs(err));
        rows.push(`${name.padEnd(7)} | ${String(offset).padStart(6)} | ${s.cents.toFixed(2).padStart(8)} | ${err.toFixed(2).padStart(5)}`);
        expect(s.midi, `${name} ${offset}`).toBe(midi);
        expect(noteName(s.midi!)).toBe(name);
        expect(Math.abs(err), `${name} ${offset}`).toBeLessThanOrEqual(2);
      }
    }
    console.log(`${rows.join('\n')}\nmax |error| = ${max.toFixed(2)} cents`);
  });

  it('calls a clean tone steady and a 25-cent wobble not steady', () => {
    expect(held(79, {}).steady).toBe(true);
    const wobbly = held(79, { wobbleCents: 25 });
    expect(wobbly.steady).toBe(false);
    expect(wobbly.wobble).toBeGreaterThan(12);
  });
});
