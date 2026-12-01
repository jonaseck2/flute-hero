// The app's own melody voice for second harmony: a soft triangle with a fast decay, so it does not
// sound like a recorder (flat overtone ladder, no sustain). Pure waveform plus a Web Audio player.
import type { Song } from '../song/types';
import { noteFreq } from '../audio/synth';

export const MELODY_LEAD_S = 0.15;
const HARMONICS = 7; // odd partials 1, 3, 5, ... of a triangle, amplitude 1/n^2
const ATTACK_S = 0.012;
const RELEASE_S = 0.04;
const DECAY_TAU_S = 0.4;

export interface MelodyVoiceOpts {
  /** Amplitude of the voice's loudest sample, 0..1 (before any level scaling). */
  amp?: number;
  /** Seconds of silence before beat 0. */
  leadS?: number;
  /** Extra delay in ms, as a phone speaker plus the microphone path adds. */
  delayMs?: number;
}

/** The melody rendered as audio: one note per song note at sounding pitch for `writtenOffset`. */
export function melodyWaveform(song: Song, tempo: number, writtenOffset: number, sampleRate: number, opts: MelodyVoiceOpts = {}): Float32Array {
  const { amp = 0.3, leadS = MELODY_LEAD_S, delayMs = 0 } = opts;
  const spb = 60 / (song.bpm * tempo);
  const shift = leadS + delayMs / 1000;
  const ends = song.notes.map((n) => shift + n.beat * spb + Math.max(0.08, n.beats * spb * 0.9));
  const out = new Float32Array(Math.ceil((Math.max(shift, ...ends) + 0.1) * sampleRate));
  const norm = Array.from({ length: HARMONICS }, (_, k) => 1 / (2 * k + 1) ** 2).reduce((a, b) => a + b, 0);
  song.notes.forEach((n, i) => {
    const start = shift + n.beat * spb;
    const len = ends[i]! - start;
    const f = noteFreq(n.midi, writtenOffset);
    const a = Math.floor(start * sampleRate);
    const b = Math.min(out.length, Math.floor(ends[i]! * sampleRate));
    for (let s = a; s < b; s++) {
      const t = (s - a) / sampleRate;
      let v = 0;
      for (let k = 0; k < HARMONICS; k++) {
        const h = 2 * k + 1;
        if (f * h < sampleRate / 2) v += Math.sin(2 * Math.PI * f * h * t) * (k % 2 === 0 ? 1 : -1) / (h * h);
      }
      const env = Math.min(1, t / ATTACK_S) * Math.exp(-t / DECAY_TAU_S) * Math.min(1, (len - t) / RELEASE_S);
      out[s] = out[s]! + (amp * v * env) / norm;
    }
  });
  return out;
}

/** Plays the melody voice through its own AudioContext, as `playSong` does. `level` is a linear gain. */
export function playMelody(song: Song, tempo: number, writtenOffset: number, opts: { level: number; timbre: 'triangle-soft' }): { stop(): void; t0: number } {
  const ctx = new AudioContext();
  const wave = melodyWaveform(song, tempo, writtenOffset, ctx.sampleRate, { amp: 0.6 * opts.level, leadS: 0 });
  const buffer = ctx.createBuffer(1, wave.length, ctx.sampleRate);
  buffer.getChannelData(0).set(wave);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.connect(ctx.destination);
  const t0 = ctx.currentTime + MELODY_LEAD_S;
  src.start(t0);
  let stopped = false;
  const stop = (): void => {
    if (stopped) return;
    stopped = true;
    try { src.stop(); } catch { /* already ended */ }
    void ctx.close().catch(() => undefined);
  };
  src.onended = stop;
  return { stop, t0 };
}
