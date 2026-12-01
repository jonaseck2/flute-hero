import { analyseFrame, resolveInstrument, type AnalysedFrame, type Exclude, type InstrumentAt } from '../../src/audio/analyse';
import type { DrumMask } from '../../src/audio/drumMask';
import { NoteTracker, type TrackEvent } from '../../src/audio/tracker';
import { SOPRANO } from '../../src/song/instruments';

const WINDOW = 2048; // AnalyserNode.fftSize in mic.ts

/**
 * Offline stand-in for mic.ts: slides a 2048-sample window over the audio. The default hop of 800
 * samples is one 60 fps animation frame at 48 kHz. Each frame is stamped with the time of its newest
 * sample, as an AnalyserNode returns the most recent fftSize samples. `inst` (one instrument, or a function of the frame time) goes to analyseFrame.
 */
export function runOffline(audio: Float32Array, sampleRate: number, hopSamples = 800, inst: InstrumentAt = SOPRANO, mask?: DrumMask, exclude?: (t: number) => Exclude | undefined): AnalysedFrame[] {
  const out: AnalysedFrame[] = [];
  for (let end = WINDOW; end <= audio.length; end += hopSamples) {
    const t = end / sampleRate;
    out.push(analyseFrame(audio.subarray(end - WINDOW, end), sampleRate, t, resolveInstrument(inst, t), mask, exclude?.(t)));
  }
  return out;
}

/** Feeds frames to a NoteTracker, as playScreen.ts does, and collects every event. `range` defaults to 60–86. */
export function trackOffline(frames: AnalysedFrame[], range?: [number, number]): TrackEvent[] {
  const tracker = new NoteTracker({ range });
  return frames.flatMap((f) => tracker.push(f));
}

/** Slides a `window`-sample buffer over the audio. `t` is the time of the newest sample (audio seconds). */
export function slideBuffers(audio: Float32Array, sampleRate: number, window: number, hop: number): { buf: Float32Array; t: number }[] {
  const out: { buf: Float32Array; t: number }[] = [];
  for (let end = window; end <= audio.length; end += hop) out.push({ buf: audio.subarray(end - window, end), t: end / sampleRate });
  return out;
}
