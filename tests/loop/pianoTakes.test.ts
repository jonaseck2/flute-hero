import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createTracker } from '../../src/audio/pianoTracker';
import { NoteTracker } from '../../src/audio/tracker';
import { pianoPlan } from '../../src/piano/plan';
import { decodeWav } from '../../src/poly/wav';
import { tunedPiano } from '../../src/song/instruments';
import { runOffline } from '../helpers/offline';

// The parent's recordings (2026-12-25) stay out of this public repo. Run with
// PIANO_TAKES=<folder with take1.wav and take2.wav> npx vitest run tests/loop/pianoTakes.test.ts
const dir = process.env.PIANO_TAKES ?? '';

const lcs = (x: number[], y: number[]): number => {
  const d = Array.from({ length: x.length + 1 }, () => new Array<number>(y.length + 1).fill(0));
  for (let i = 1; i <= x.length; i++) for (let j = 1; j <= y.length; j++) d[i]![j] = x[i - 1] === y[j - 1] ? d[i - 1]![j - 1]! + 1 : Math.max(d[i - 1]![j]!, d[i]![j - 1]!);
  return d[x.length]![y.length]!;
};

describe.skipIf(!dir || !existsSync(`${dir}/take1.wav`))('real piano, 43 cents flat', () => {
  it('the strike gate removes most extra notes and keeps the played ones', () => {
    const plan = pianoPlan();
    const of = (s: string): number[] => plan.filter((x) => x.section === s).map((x) => x.midi);
    const parts: [string, number, number, number[]][] = [
      ['take1', 6, 59.7, Array.from({ length: 27 }, (_, i) => 48 + i)], // played one octave down
      ['take2', 3.5, 27, of('White keys, one at a time')],
      ['take2', 47, 51.6, [60, 60, 60]], ['take2', 52, 56.7, Array<number>(5).fill(67)], ['take2', 57.2, 61.8, Array<number>(6).fill(76)],
      ['take2', 62, 74.5, of('Scale, notes joined')],
      ['take2', 75.3, 90.3, of('Broder Jakob').slice(0, 20)],
    ];
    const total = { gated: { found: 0, extra: 0 }, plain: { found: 0, extra: 0 } };
    for (const take of ['take1', 'take2']) {
      const { samples, sampleRate } = decodeWav(new Uint8Array(readFileSync(`${dir}/${take}.wav`)));
      const low = take === 'take1';
      const inst = { ...tunedPiano(-43), ...(low ? { fmin: 120 } : {}), range: (low ? [45, 90] : [60, 86]) as [number, number] };
      const frames = runOffline(samples, sampleRate, 800, inst);
      for (const [name, tr] of [['gated', createTracker(inst)], ['plain', new NoteTracker({ range: inst.range })]] as const) {
        const on = frames.flatMap((f) => tr.push(f)).flatMap((e) => (e.type === 'onset' ? [e] : []));
        for (const [t, from, to, want] of parts) {
          if (t !== take) continue;
          const got = on.filter((e) => e.t >= from && e.t < to).map((e) => e.midi);
          const hit = lcs(want, got);
          total[name].found += hit;
          total[name].extra += got.length - hit;
        }
      }
    }
    console.log(`of ${parts.reduce((a, p) => a + p[3].length, 0)}:`, JSON.stringify(total));
    expect(total.gated.extra).toBeLessThan(total.plain.extra / 2);
    expect(total.gated.found).toBeGreaterThanOrEqual(total.plain.found - 5);
  });
});
