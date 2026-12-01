import { analyseFrame, type AnalysedFrame } from '../../src/audio/analyse';
import type { DrumMask } from '../../src/audio/drumMask';
import { NoteTracker, type TrackEvent } from '../../src/audio/tracker';
import { SOPRANO, type Instrument } from '../../src/song/instruments';

const WINDOW = 2048; // AnalyserNode.fftSize in mic.ts

/**
 * Offline stand-in for mic.ts: slides a 2048-sample window over the audio. The default hop of 800
 * samples is one 60 fps animation frame at 48 kHz. Each frame is stamped with the time of its newest
 * sample, as an AnalyserNode returns the most recent fftSize samples. `inst` goes to analyseFrame.
 */
export function runOffline(audio: Float32Array, sampleRate: number, hopSamples = 800, inst: Instrument = SOPRANO, mask?: DrumMask): AnalysedFrame[] {
  const out: AnalysedFrame[] = [];
  for (let end = WINDOW; end <= audio.length; end += hopSamples) {
    out.push(analyseFrame(audio.subarray(end - WINDOW, end), sampleRate, end / sampleRate, inst, mask));
  }
  return out;
}

/** Feeds frames to a NoteTracker, as playScreen.ts does, and collects every event. `range` defaults to 60–86. */
export function trackOffline(frames: AnalysedFrame[], range?: [number, number]): TrackEvent[] {
  const tracker = new NoteTracker({ range });
  return frames.flatMap((f) => tracker.push(f));
}
