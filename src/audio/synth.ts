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
