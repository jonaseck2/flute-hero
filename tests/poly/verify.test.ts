import { describe, expect, it } from 'vitest';
import { parseMelody } from '../../src/song/notation';
import type { Song } from '../../src/song/types';
import { buildTake, midiToHz } from '../../src/poly/takes';
import { simulateRecording } from '../../src/poly/simulate';
import { judge, verify, PASS } from '../../src/poly/verify';
import { decodeWav, encodeWav16 } from '../../src/poly/wav';

// Eight bars in G major with repeats, half beats and long notes. Written pitch for soprano.
const TUNE: Song = {
  id: 'poly-test-tune',
  title: 'Poly test tune',
  bpm: 110,
  timeSig: [4, 4],
  pickupBeats: 0,
  keySig: 1,
  source: 'library',
  createdAt: 0,
  notes: parseMelody(`
    G4:1 A4:1 B4:1 G4:1 | B4:1 C5:1 D5:2 | D5:0.5 E5:0.5 D5:0.5 C5:0.5 B4:1 G4:1 | A4:1 A4:1 G4:2 |
    B4:1 B4:1 C5:1 C5:1 | D5:2 B4:2 | C5:1 B4:1 A4:1 B4:1 | G4:4`),
  libraryId: 'poly-test-tune',
};

const cents = (a: number, b: number) => 1200 * Math.log2(a / b);

describe('poly band harmonizer', () => {
  it('rules on: no band partial within 100 cents of an expected f0, fundamentals below 500 Hz, upper partials cut 20 dB', () => {
    const plan = buildTake('S2-0', { song: TUNE });
    const band = plan.band.filter((e) => e.layer !== 'tick');
    expect(band.length).toBeGreaterThan(20);
    for (const e of band) {
      const f0 = e.partials[0]!;
      expect(f0.freq).toBeLessThan(500);
      for (const p of e.partials) {
        if (p.freq > 500) expect(20 * Math.log10(p.amp / f0.amp)).toBeLessThanOrEqual(-20);
        for (const n of plan.notes) {
          const overlap = Math.min(n.t + n.dur, e.t + e.dur) - Math.max(n.t, e.t) > -0.05;
          if (overlap && p.amp > 0) expect(Math.abs(cents(p.freq, midiToHz(n.midi)))).toBeGreaterThanOrEqual(100);
        }
      }
    }
    const bass = band.find((e) => e.layer === 'bass')!;
    const counter = band.find((e) => e.layer === 'counter')!;
    expect(20 * Math.log10(counter.partials[0]!.amp / bass.partials[0]!.amp)).toBeLessThanOrEqual(-10);
  });

  it('rules off doubles the melody in unison, so the comparison take has something to measure', () => {
    const plan = buildTake('S2x', { song: TUNE });
    const first = plan.notes[0]!;
    const doubled = plan.band.some(
      (e) => e.layer === 'double' && Math.abs(e.t - first.t) < 1e-6 && Math.abs(cents(e.partials[0]!.freq, midiToHz(first.midi))) < 1,
    );
    expect(doubled).toBe(true);
  });
});

describe('poly verifier on synthetic takes', () => {
  it('S1 soprano solo meets every pass threshold and finds the 37 ms round trip', () => {
    const plan = buildTake('S1', { song: TUNE });
    const { samples, sidecar } = simulateRecording(plan, { seed: 1, delayMs: 37 });
    const r = verify(samples, 48000, sidecar);
    expect(r.chirpFound).toBe(true);
    expect(r.chirpDelayMs).toBeGreaterThan(36);
    expect(r.chirpDelayMs).toBeLessThan(38);
    expect(r.creditedPct).toBeGreaterThanOrEqual(PASS.credited);
    expect(r.falseWrongPct).toBeLessThanOrEqual(PASS.falseWrong);
    expect(r.onsetMedianMs!).toBeLessThanOrEqual(PASS.onsetMedianMs);
    expect(r.onsetP95Ms!).toBeLessThanOrEqual(PASS.onsetP95Ms);
    expect(r.bandDelayJitterMs!).toBeLessThanOrEqual(PASS.jitterMs);
    expect(judge(r, sidecar).pass).toBe(true);
  });

  it('S2 at 0 dB with the harmonizer rules still credits at least 90 % of correct notes', () => {
    const plan = buildTake('S2-0', { song: TUNE });
    const { samples, sidecar } = simulateRecording(plan, { seed: 2, delayMs: 52 });
    const r = verify(samples, 48000, sidecar);
    expect(r.creditedPct).toBeGreaterThanOrEqual(PASS.creditedBand0);
    expect(r.falseWrongPct).toBeLessThanOrEqual(PASS.falseWrong);
    expect(r.bandMinusPlayerDb).not.toBeNull();
    expect(judge(r, sidecar).pass).toBe(true);
  });

  it('D1 duet: collisions credited by rule, the crossing (swap) pair and all other intervals credited', () => {
    const plan = buildTake('D1', {});
    const { samples, sidecar } = simulateRecording(plan, { seed: 3, delayMs: 41 });
    const r = verify(samples, 48000, sidecar);
    const coll = r.notes.filter((n) => n.collision);
    expect(coll.length).toBeGreaterThanOrEqual(6); // unison, octave, twelfth x 2 parts
    expect(coll.every((n) => n.verdict === 'hit')).toBe(true);
    const swap = r.notes.filter((n) => n.label === 'crossing');
    expect(swap.length).toBe(2);
    expect(swap.every((n) => n.verdict === 'hit' && n.byRule === null)).toBe(true);
    expect(r.creditedPct).toBeGreaterThanOrEqual(PASS.credited);
    expect(r.falseWrongPct).toBe(0);
    // m2 and M2 above 400 Hz sit inside the 1024-sample onset main lobe: excluded, not mis-measured.
    expect(r.counts.onsetSkipped).toBeGreaterThanOrEqual(4);
    expect(r.onsetP95Ms!).toBeLessThanOrEqual(PASS.onsetP95Ms);
    expect(judge(r, sidecar).pass).toBe(true);
  });

  it('a missing collision note is still credited (anti-goal), a missing non-collision note is not', () => {
    const plan = buildTake('D1', {});
    const octaveAlto = plan.notes.findIndex((n) => n.part === 'alto' && n.label === 'octave');
    const m3Alto = plan.notes.findIndex((n) => n.part === 'alto' && n.label === 'm3');
    const { samples, sidecar } = simulateRecording(plan, { seed: 4, silent: [octaveAlto, m3Alto] });
    const r = verify(samples, 48000, sidecar);
    expect(r.notes[octaveAlto]!.verdict).toBe('hit');
    expect(r.notes[octaveAlto]!.byRule).toBe('collision');
    expect(r.notes[m3Alto]!.verdict).not.toBe('hit');
  });

  it('W solo: flags at least 70 % of deliberate wrong notes, names them wrong, and keeps correct notes clean', () => {
    const plan = buildTake('W-solo', { song: TUNE });
    const wrongIdx = plan.notes.map((n, i) => (n.play !== n.midi ? i : -1)).filter((i) => i >= 0);
    expect(wrongIdx.length).toBeGreaterThanOrEqual(5);
    const { samples, sidecar } = simulateRecording(plan, { seed: 5 });
    const r = verify(samples, 48000, sidecar);
    expect(r.wrongFlagPct!).toBeGreaterThanOrEqual(PASS.wrongFlag);
    expect(r.notes[wrongIdx[0]!]!.verdict).toBe('wrong');
    expect(r.falseWrongPct).toBeLessThanOrEqual(PASS.falseWrong);
    expect(judge(r, sidecar).pass).toBe(true);
  });

  it('W duet: flags wrong notes of both players while the partner plays', () => {
    const plan = buildTake('W-duet', {});
    const { samples, sidecar } = simulateRecording(plan, { seed: 6 });
    const r = verify(samples, 48000, sidecar);
    for (const part of ['soprano', 'alto'] as const) {
      const w = r.notes.filter((n) => n.part === part && n.scriptedWrong && !n.collision);
      expect(w.length).toBeGreaterThanOrEqual(8);
      expect(w.filter((n) => n.verdict === 'wrong').length / w.length).toBeGreaterThanOrEqual(0.7);
    }
    expect(r.falseWrongPct).toBeLessThanOrEqual(PASS.falseWrong);
  });

  it('a silent note in a solo take is missed, not wrong', () => {
    const plan = buildTake('S1', { song: TUNE });
    const { samples, sidecar } = simulateRecording(plan, { seed: 7, silent: [5] });
    const r = verify(samples, 48000, sidecar);
    expect(r.notes[5]!.verdict).toBe('missed');
  });

  it('WAV round trip (16-bit) gives the same verdicts as the float recording', () => {
    const plan = buildTake('S2-3', { song: TUNE });
    const { samples, sidecar } = simulateRecording(plan, { seed: 8 });
    const wav = decodeWav(encodeWav16(samples, 48000));
    expect(wav.sampleRate).toBe(48000);
    const a = verify(samples, 48000, sidecar);
    const b = verify(wav.samples, wav.sampleRate, sidecar);
    expect(b.notes.map((n) => n.verdict)).toEqual(a.notes.map((n) => n.verdict));
    expect(b.msPerFrameP95).toBeGreaterThan(0);
  });
});
