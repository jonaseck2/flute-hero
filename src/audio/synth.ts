import type { Song } from '../song/types';

/** Sounding frequency in Hz of a written MIDI note: sounding = written - writtenOffset. */
export function noteFreq(writtenMidi: number, writtenOffset: number): number {
  return 440 * 2 ** ((writtenMidi - writtenOffset - 69) / 12);
}

/** Plays the song with a soft synthesised tone at sounding pitch for an instrument's `writtenOffset`. */
export function playSong(song: Song, tempoFactor: number, writtenOffset = -12): { stop(): void; done: Promise<void> } {
  const ctx = new AudioContext();
  const spb = 60 / (song.bpm * tempoFactor);
  const t0 = ctx.currentTime + 0.15;
  const master = ctx.createGain();
  master.gain.value = 0.22;
  master.connect(ctx.destination);
  let end = t0;
  for (const n of song.notes) {
    const start = t0 + n.beat * spb;
    const len = Math.max(0.08, n.beats * spb * 0.9);
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = noteFreq(n.midi, writtenOffset);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(1, start + 0.02);
    g.gain.setValueAtTime(1, start + len - 0.04);
    g.gain.linearRampToValueAtTime(0, start + len);
    osc.connect(g).connect(master);
    osc.start(start);
    osc.stop(start + len + 0.01);
    end = Math.max(end, start + len);
  }
  let finish: () => void = () => undefined;
  const done = new Promise<void>((resolve) => (finish = resolve));
  const timer = setTimeout(() => stop(), (end - ctx.currentTime + 0.2) * 1000);
  let stopped = false;
  function stop(): void {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    void ctx.close().catch(() => undefined);
    finish();
  }
  return { stop, done };
}

/** Seconds from the synth start until the first note sounds. */
export const SYNTH_LEAD_S = 0.15;

/** Plays `count` short metronome clicks at `bpm`. `done` resolves after the last click, or when `stop()` closes the context. */
export function playClicks(count: number, bpm: number): { stop(): void; done: Promise<void> } {
  const ctx = new AudioContext();
  const spb = 60 / bpm;
  const t0 = ctx.currentTime + 0.1;
  for (let i = 0; i < count; i++) {
    const t = t0 + i * spb;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = i === 0 ? 1600 : 1200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.07);
  }
  let finish: () => void = () => undefined;
  const done = new Promise<void>((resolve) => (finish = resolve));
  let stopped = false;
  const timer = setTimeout(() => stop(), (count * spb + 0.1) * 1000);
  function stop(): void {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    void ctx.close().catch(() => undefined);
    finish();
  }
  return { stop, done };
}

// ---------- March click ----------
const CLICK_S = 0.03;
const CLICK_RAMP_S = 0.002;
/** RMS of a Listen tone: triangle wave, amplitude 0.22 (the master gain in playSong). */
export const SYNTH_TONE_RMS = 0.22 / Math.sqrt(3);
/** The click level relative to the tone RMS. Measured with the virtual player: -18 dB moves 0 of 99 onsets, -12 dB moves 2 (17 ms), -6 dB moves 24. */
export const MARCH_CLICK_DB = -18;
/** RMS of the beat-1 burst at the shipped level. The other beats are 6 dB lower. */
export const MARCH_CLICK_RMS = SYNTH_TONE_RMS * 10 ** (MARCH_CLICK_DB / 20);
const BAND_LOW = 2000;
const BAND_HIGH = 4000;

/** RBJ band-pass (constant 0 dB peak), centre sqrt(low x high), bandwidth high - low. */
function bandpass(x: Float32Array, sampleRate: number): Float32Array {
  const f0 = Math.sqrt(BAND_LOW * BAND_HIGH);
  const q = f0 / (BAND_HIGH - BAND_LOW);
  const w0 = (2 * Math.PI * f0) / sampleRate;
  const alpha = Math.sin(w0) / (2 * q);
  const a0 = 1 + alpha;
  const b0 = alpha / a0, b2 = -alpha / a0;
  const a1 = (-2 * Math.cos(w0)) / a0, a2 = (1 - alpha) / a0;
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = b0 * x[i]! + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x[i]!; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}

/**
 * The march click rendered offline: `beats` bursts of 30 ms white noise, band-passed 2-4 kHz, one per beat
 * from sample 0. Beat 1 of each bar has RMS `toneRms` at `db`, the others are 6 dB lower. Deterministic.
 * `phase`: the accent falls on click beats where (b + phase) % beatsPerBar is 0.
 */
export function marchClickBuffer(
  bpm: number, beats: number, beatsPerBar: number, sampleRate: number, db = MARCH_CLICK_DB, toneRms = SYNTH_TONE_RMS, phase = 0,
): Float32Array {
  const burstN = Math.round(CLICK_S * sampleRate);
  const rampN = Math.round(CLICK_RAMP_S * sampleRate);
  let seed = 12345;
  const noise = new Float32Array(burstN);
  for (let i = 0; i < burstN; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    noise[i] = (seed / 2 ** 32) * 2 - 1;
  }
  const burst = bandpass(noise, sampleRate);
  for (let i = 0; i < burstN; i++) burst[i] = burst[i]! * Math.min(1, i / rampN, (burstN - i) / rampN);
  let sum = 0;
  for (const v of burst) sum += v * v;
  const unit = (toneRms * 10 ** (db / 20)) / Math.sqrt(sum / burstN);
  const spb = 60 / bpm;
  const out = new Float32Array(Math.ceil(beats * spb * sampleRate) + burstN);
  for (let b = 0; b < beats; b++) {
    const gain = unit * ((b + phase) % beatsPerBar === 0 ? 1 : 0.5);
    const at = Math.round(b * spb * sampleRate);
    for (let i = 0; i < burstN; i++) out[at + i] = burst[i]! * gain;
  }
  return out;
}

/**
 * Plays the march click for `beats` beats, the first burst `leadS` seconds ahead (default 0.1). `done` resolves after the
 * last burst, or on `stop()`. `db` is the level relative to the tone RMS (shipped: MARCH_CLICK_DB).
 */
export function playMarchClick(
  bpm: number, beats: number, beatsPerBar: number, db = MARCH_CLICK_DB, leadS = 0.1, phase = 0,
): { stop(): void; done: Promise<void> } {
  const ctx = new AudioContext();
  const data = marchClickBuffer(bpm, beats, beatsPerBar, ctx.sampleRate, db, SYNTH_TONE_RMS, phase);
  const buf = ctx.createBuffer(1, data.length, ctx.sampleRate);
  buf.copyToChannel(data as Float32Array<ArrayBuffer>, 0);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(ctx.destination);
  src.start(ctx.currentTime + leadS);
  let finish: () => void = () => undefined;
  const done = new Promise<void>((resolve) => (finish = resolve));
  let stopped = false;
  const timer = setTimeout(() => stop(), (data.length / ctx.sampleRate + leadS + 0.2) * 1000);
  function stop(): void {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    void ctx.close().catch(() => undefined);
    finish();
  }
  return { stop, done };
}
