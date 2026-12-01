import { describe, expect, it } from 'vitest';
import { drumHits, mixHits, renderVoices, type Hit, type Tier } from '../../src/audio/drums';
import { DrumMask } from '../../src/audio/drumMask';
import { DRUM_GAIN, DRUM_MASK_MS } from '../../src/audio/drumConfig';
import type { TrackEvent } from '../../src/audio/tracker';
import { Combo } from '../../src/game/grading';
import { LIBRARY } from '../../src/library/songs';
import { barLength } from '../../src/song/constants';
import type { Song } from '../../src/song/types';
import { LEAD_S, plannedNotes, renderPerformance } from '../helpers/virtualPlayer';
import { runOffline, trackOffline } from '../helpers/offline';

/**
 * Closed-loop gap table: a clean virtual performance plus field drums at a level (accent peak 10 ms RMS against the
 * recorder's sustained RMS) and a speaker-to-mic delay, tracked with and without the drum mask.
 * Method: the mask gets the undelayed hit times shifted by LEAD_S, the mixed-in drums are delayed by the row's delay.
 * Outcome and the DRUM_MASK_MS / volume-cap decision: see .superpowers/sdd/2026-12-01-fife-drum/task-3-report.md and
 * OUTCOME (DRUM_MASK_MS 30, no widening needed): 0 missed, 0 extra at -20 and -10 dB, every delay, mask on and off.
 * At -6 dB: 0/0 at 0 and 40 ms, 13 missed and 13 extra at 80 ms (mask on and off alike). The volume cap is set to the
 * -10 dB level. The mask raises lag p50 from 26 to 43 ms because 10.1 % of frames are masked.
 */
const RATE = 48000;
const IDS = ['vysjnij-volotjok', 'fairy-dance', 'skye-boat-song', 'farandole'];
const LEVELS = [-20, -10, -6];
const DELAYS_MS = [0, 40, 80];
type Onset = Extract<TrackEvent, { type: 'onset' }>;

const song = (id: string): Song => {
  const s = LIBRARY.find((x) => x.id === id);
  if (!s) throw new Error(`no song ${id}`);
  return s;
};

/** Tier per bar that a perfect run reaches: a Combo fed `perfect` for each note that starts before the bar. */
function perfectTiers(s: Song): (bar: number) => Tier {
  const sorted = [...s.notes].sort((a, b) => a.beat - b.beat);
  const len = barLength(s.timeSig);
  return (bar) => {
    const combo = new Combo();
    const barStart = s.pickupBeats + bar * len;
    for (const n of sorted) if (n.beat < barStart - 1e-9) combo.hit('perfect');
    return combo.multiplier;
  };
}

/** Peak RMS over 10 ms windows. */
function peakRms10(buf: Float32Array): number {
  const w = Math.round(RATE * 0.01);
  let peak = 0;
  for (let i = 0; i + w <= buf.length; i += w >> 1) {
    let s = 0;
    for (let j = 0; j < w; j++) s += buf[i + j]! ** 2;
    peak = Math.max(peak, Math.sqrt(s / w));
  }
  return peak;
}

/** Mean of the 10 ms RMS windows that reach half the peak: the recorder's sustained level. */
function sustainedRms(buf: Float32Array): number {
  const w = Math.round(RATE * 0.01);
  const r: number[] = [];
  for (let i = 0; i + w <= buf.length; i += w) {
    let s = 0;
    for (let j = 0; j < w; j++) s += buf[i + j]! ** 2;
    r.push(Math.sqrt(s / w));
  }
  const peak = Math.max(...r);
  const on = r.filter((x) => x >= peak / 2);
  return on.reduce((a, b) => a + b, 0) / on.length;
}

const voices = renderVoices(RATE);
const accentPeak = peakRms10(mixHits([{ t: 0.01, voice: 'accent', gain: DRUM_GAIN.accent }], voices, RATE, Math.round(RATE * 0.3)));

type Row = { missed: number; extra: number; lag: number[]; masked: number; frames: number; notes: number };

function run(s: Song, levelDb: number, delayMs: number, useMask: boolean): Row {
  const clean = renderPerformance(s);
  const plan = plannedNotes(s);
  const hits: Hit[] = drumHits(s, 1, perfectTiers(s));
  const scale = (sustainedRms(clean) * 10 ** (levelDb / 20)) / accentPeak;
  const shifted = hits.map((h) => ({ ...h, t: h.t + LEAD_S + delayMs / 1000, gain: h.gain * scale }));
  const drums = mixHits(shifted, voices, RATE, clean.length);
  const audio = new Float32Array(clean.length);
  for (let i = 0; i < audio.length; i++) audio[i] = clean[i]! + drums[i]!;
  let mask: DrumMask | undefined;
  if (useMask) {
    mask = new DrumMask();
    for (const h of hits) mask.add(h.t + LEAD_S);
  }
  const frames = runOffline(audio, RATE, 800, undefined, mask);
  const onsets = trackOffline(frames).filter((e): e is Onset => e.type === 'onset');
  const used = new Set<number>();
  const lag: number[] = [];
  let missed = 0;
  for (const n of plan) {
    const k = onsets.findIndex((e, j) => !used.has(j) && e.midi === n.midi && e.t >= n.start - 0.03 && e.t <= n.start + 0.15);
    if (k < 0) missed++;
    else {
      used.add(k);
      lag.push((onsets[k]!.t - n.start) * 1000);
    }
  }
  return { missed, extra: onsets.length - used.size, lag, masked: frames.filter((f) => f.masked).length, frames: frames.length, notes: plan.length };
}

const q = (xs: number[], p: number) => {
  const a = [...xs].sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.floor(a.length * p))] ?? NaN;
};

/** Sums over the four songs. */
function cell(levelDb: number, delayMs: number, useMask: boolean) {
  const rows = IDS.map((id) => run(song(id), levelDb, delayMs, useMask));
  const lag = rows.flatMap((r) => r.lag);
  return {
    missed: rows.reduce((a, r) => a + r.missed, 0),
    extra: rows.reduce((a, r) => a + r.extra, 0),
    notes: rows.reduce((a, r) => a + r.notes, 0),
    p50: q(lag, 0.5),
    p95: q(lag, 0.95),
    max: Math.max(...lag),
    share: rows.reduce((a, r) => a + r.masked, 0) / rows.reduce((a, r) => a + r.frames, 0),
    perSong: rows.map((r) => `${r.missed}/${r.extra}`).join(' '),
  };
}

describe(`drums in the loop, DRUM_MASK_MS ${DRUM_MASK_MS}`, () => {
  const table: string[] = [];
  const results = new Map<string, ReturnType<typeof cell>>();
  for (const level of LEVELS) {
    for (const delay of DELAYS_MS) {
      for (const useMask of [false, true]) {
        const r = cell(level, delay, useMask);
        results.set(`${level}/${delay}/${useMask}`, r);
        table.push(
          `${String(level).padStart(4)} dB  ${String(delay).padStart(2)} ms  mask ${useMask ? 'on ' : 'off'}  missed ${String(r.missed).padStart(3)}  extra ${String(r.extra).padStart(3)}  ` +
            `lag p50 ${r.p50.toFixed(0)} / p95 ${r.p95.toFixed(0)} / max ${r.max.toFixed(0)} ms  masked ${(r.share * 100).toFixed(1)} %  (missed/extra per song ${r.perSong})`,
        );
      }
    }
  }
  it('prints the gap table', () => {
    console.log(`DRUM_MASK_MS ${DRUM_MASK_MS}, ${[...results.values()][0]!.notes} notes\n${table.join('\n')}`);
    expect(table.length).toBe(LEVELS.length * DELAYS_MS.length * 2);
  });
  for (const level of [-20, -10]) {
    for (const delay of DELAYS_MS) {
      it(`${level} dB, ${delay} ms, mask on: 0 missed, 0 extra`, () => {
        const r = results.get(`${level}/${delay}/true`)!;
        expect({ missed: r.missed, extra: r.extra }).toEqual({ missed: 0, extra: 0 });
        expect(r.share).toBeGreaterThan(0);
      });
    }
  }
});
