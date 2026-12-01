import { describe, expect, it } from 'vitest';
import { marchClickBuffer, MARCH_CLICK_DB, MARCH_CLICK_RMS, SYNTH_TONE_RMS } from '../../src/audio/synth';
import type { TrackEvent } from '../../src/audio/tracker';
import { makeDrill } from '../../src/game/drills';
import { pickWeakness, type NoteStat } from '../../src/game/weakness';
import { LIBRARY } from '../../src/library/songs';
import type { Song } from '../../src/song/types';
import { LEAD_S, plannedNotes, renderPerformance, type PerformanceOpts } from '../helpers/virtualPlayer';
import { runOffline, trackOffline } from '../helpers/offline';

const RATE = 48000;
type Onset = Extract<TrackEvent, { type: 'onset' }>;
const york = LIBRARY.find((s) => s.id === 'york-fusiliers')!;

function onsetsOf(audio: Float32Array): Onset[] {
  return trackOffline(runOffline(audio, RATE)).filter((e): e is Onset => e.type === 'onset');
}

/** NoteStats for one run: each note paired with the onset of its pitch nearest the nominal start (-60..+250 ms). */
function statsOf(s: Song, opts: PerformanceOpts): NoteStat[] {
  const onsets = onsetsOf(renderPerformance(s, opts));
  const nominal = plannedNotes(s); // no lateMs: the score's own time
  const sorted = [...s.notes].sort((a, b) => a.beat - b.beat);
  return nominal.map((p, i) => {
    let best: Onset | undefined;
    for (const o of onsets) {
      if (o.midi !== p.midi || o.t < p.start - 0.06 || o.t > p.start + 0.25) continue;
      if (!best || Math.abs(o.t - p.start) < Math.abs(best.t - p.start)) best = o;
    }
    return {
      midi: p.midi, prevMidi: i > 0 ? nominal[i - 1]!.midi : null, grade: best ? 'perfect' : null, cents: 0, wobble: 2,
      clean: true, dtMs: best ? (best.t - p.start) * 1000 : null, beats: sorted[i]!.beats, firstTry: true,
    };
  });
}

describe('march loop', () => {
  it('(a) late short notes after dotted notes give a dotted weakness; on-time play gives none', () => {
    const s = makeDrill({ kind: 'dotted' }, york).song!;
    const late = statsOf(s, { lateMs: 90 });
    const dts = late.filter((_, i) => i > 0 && late[i - 1]!.beats === 0.75).map((x) => x.dtMs);
    expect(pickWeakness([late, late, late])).toMatchObject({ kind: 'dotted' });
    const clean = statsOf(s, {});
    expect(pickWeakness([clean, clean, clean])).toBeNull();
    // Print for the record: dt of short notes, late vs clean.
    const mean = (a: (number | null)[]): number => a.reduce<number>((x, y) => x + (y ?? 0), 0) / a.length;
    const cleanDts = clean.filter((_, i) => i > 0 && clean[i - 1]!.beats === 0.75).map((x) => x.dtMs);
    console.log(`dotted: short-note dt late ${mean(dts).toFixed(0)} ms, clean ${mean(cleanDts).toFixed(0)} ms`);
  }, 120000);

  it('(b) sixteenth gap table', () => {
    const rows: string[] = ['bpm | sixteenth ms | expected | detected | extra | missed | max |dt| ms'];
    let top = 60; // step 20 from 80: top stays 60 unless 80 is 1:1
    for (const bpm of [80, 100, 120, 140, 160, 180]) {
      const s = makeDrill({ kind: 'crisp', midi: 72 }, { ...york, bpm }).song!;
      const plan = plannedNotes(s);
      const onsets = onsetsOf(renderPerformance(s));
      let hit = 0, worst = 0;
      const used = new Set<number>();
      for (const p of plan) {
        const k = onsets.findIndex((o, j) => !used.has(j) && o.midi === p.midi && Math.abs(o.t - p.start) <= 0.06 + 0.03);
        if (k >= 0) { used.add(k); hit++; worst = Math.max(worst, Math.abs(onsets[k]!.t - p.start) * 1000); }
      }
      const extra = onsets.length - hit;
      const oneToOne = hit === plan.length && extra === 0;
      if (oneToOne && top === bpm - 20) top = bpm;
      rows.push(`${bpm} | ${(15000 / bpm).toFixed(0)} | ${plan.length} | ${onsets.length} | ${extra} | ${plan.length - hit} | ${worst.toFixed(0)}`);
    }
    console.log(rows.join('\n') + `\nhighest bpm with 1:1 onsets (contiguous from 80): ${top} (60 = none)`);
    expect(top).toBeGreaterThanOrEqual(120); // measured 2026-12-01: 1:1 up to 120 bpm, 140 misses 20 of 160
  }, 300000);

  it('(c) the march click at the shipped level (-18 dB of the tone) shifts no onset; louder clicks do', () => {
    // First 24 bars of the march (all strains' rhythm shapes), clicked at the song's tempo and bar.
    const s: Song = { ...york, notes: york.notes.filter((n) => n.beat < 48) };
    const base = renderPerformance(s);
    let sumSq = 0, n = 0;
    for (const v of base) if (Math.abs(v) > 1e-4) { sumSq += v * v; n++; }
    const toneRms = Math.sqrt(sumSq / n);
    const beats = Math.ceil(((base.length / RATE - LEAD_S) * s.bpm) / 60);
    const clean = onsetsOf(base).map((o) => [Math.round(o.t * 1000), o.midi]);
    const rows = ['click dB vs tone | onsets | same pitches | onsets shifted | max shift ms'];
    for (const db of [MARCH_CLICK_DB, -12, -6, 0, 6]) {
      const click = marchClickBuffer(s.bpm, beats, s.timeSig[0], RATE, db, toneRms);
      const mixed = base.slice();
      const at = Math.round(LEAD_S * RATE);
      for (let i = 0; i < click.length && at + i < mixed.length; i++) mixed[at + i]! += click[i]!;
      const got = onsetsOf(mixed).map((o) => [Math.round(o.t * 1000), o.midi]);
      const same = got.length === clean.length && got.every((o, i) => o[1] === clean[i]![1]);
      const shifts = got.map((o, i) => Math.abs(o[0]! - (clean[i]?.[0] ?? 1e9)));
      const moved = shifts.filter((d) => d > 1).length;
      rows.push(`${db} | ${got.length} (clean ${clean.length}) | ${same} | ${moved} | ${Math.max(...shifts)}`);
      if (db === MARCH_CLICK_DB) {
        expect(MARCH_CLICK_DB).toBe(-18);
        expect(got.map((o) => o[1])).toEqual(clean.map((o) => o[1]));
        expect(moved).toBe(0); // measured 2026-12-01: 0 of 99 onsets shift at -18 dB
        expect(Math.max(...shifts)).toBeLessThanOrEqual(1);
      }
      if (db === -6) {
        expect(got.map((o) => o[1])).toEqual(clean.map((o) => o[1]));
        expect(Math.max(...shifts)).toBeLessThanOrEqual(50); // measured 2026-12-01: 24 of 99 onsets move, max 50 ms (3 frames). Not 0: the 2-4 kHz band overlaps the recorder's fundamentals
      }
    }
    console.log(rows.join('\n'));
  }, 300000);

  it('marchClickBuffer: 30 ms bursts, beat 1 6 dB above the others, silent between', () => {
    const buf = marchClickBuffer(120, 4, 2, RATE);
    const rms = (from: number, to: number): number => Math.sqrt(buf.slice(from, to).reduce((a, v) => a + v * v, 0) / (to - from));
    const beatN = RATE / 2;
    const burst = Math.round(0.03 * RATE);
    expect(MARCH_CLICK_RMS).toBeCloseTo(SYNTH_TONE_RMS * 10 ** (-18 / 20), 8);
    expect(rms(0, burst)).toBeCloseTo(MARCH_CLICK_RMS, 5);
    expect(rms(beatN, beatN + burst)).toBeCloseTo(MARCH_CLICK_RMS / 2, 5);
    expect(rms(2 * beatN, 2 * beatN + burst)).toBeCloseTo(MARCH_CLICK_RMS, 5);
    // level parameter and accent phase
    const loud = marchClickBuffer(120, 4, 2, RATE, -6, SYNTH_TONE_RMS);
    expect(Math.sqrt(loud.slice(0, burst).reduce((a, v) => a + v * v, 0) / burst)).toBeCloseTo(SYNTH_TONE_RMS * 10 ** (-6 / 20), 5);
    const ph = marchClickBuffer(120, 4, 2, RATE, -18, SYNTH_TONE_RMS, 1);
    expect(Math.sqrt(ph.slice(0, burst).reduce((a, v) => a + v * v, 0) / burst)).toBeCloseTo(MARCH_CLICK_RMS / 2, 5);
    expect(rms(burst, beatN)).toBe(0);
  });
});
