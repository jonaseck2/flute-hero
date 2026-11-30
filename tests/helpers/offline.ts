import { analyseFrame, type AnalysedFrame } from '../../src/audio/analyse';
import { NoteTracker, type TrackEvent } from '../../src/audio/tracker';

const WINDOW = 2048; // AnalyserNode.fftSize in mic.ts

/**
 * Offline stand-in for mic.ts: slides a 2048-sample window over the audio. The default hop of 800
 * samples is one 60 fps animation frame at 48 kHz. Each frame is stamped with the time of its newest
 * sample, as an AnalyserNode returns the most recent fftSize samples.
 */
export function runOffline(audio: Float32Array, sampleRate: number, hopSamples = 800): AnalysedFrame[] {
  const out: AnalysedFrame[] = [];
  for (let end = WINDOW; end <= audio.length; end += hopSamples) {
    out.push(analyseFrame(audio.subarray(end - WINDOW, end), sampleRate, end / sampleRate));
  }
  return out;
}

/** Feeds frames to a default NoteTracker, as playScreen.ts does, and collects every event. */
export function trackOffline(frames: AnalysedFrame[]): TrackEvent[] {
  const tracker = new NoteTracker();
  return frames.flatMap((f) => tracker.push(f));
}
