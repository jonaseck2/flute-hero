import { analyseFrame, resolveInstrument, type AnalysedFrame, type Exclude, type InstrumentAt } from './analyse';
import type { DrumMask } from './drumMask';
import { en } from '../i18n/en';
import { SOPRANO } from '../song/instruments';

export type Mic = { stream: MediaStream; frames(cb: (f: AnalysedFrame) => void): () => void; setMask(mask: DrumMask | null): void;
  /** The app's own melody note at frame time `t` (written pitch), or undefined; analysed frames next to it count as silent. */
  setExclude(fn: ((t: number) => Exclude | undefined) | null): void;
  /** Raw time-domain buffers of `fftSize` samples (4096) from a second analyser on the same source, one per animation frame. */
  buffers(fftSize: 4096, cb: (buf: Float32Array, sampleRate: number, t: number) => void): () => void;
  close(): void;
};

/**
 * Opens the microphone with all browser processing off (spike settings). Call from a user gesture.
 * Frames are analysed for `inst` (YIN range and written offset), resolved per frame with the frame time when it is a function.
 */
export async function openMic(inst: InstrumentAt = SOPRANO): Promise<Mic> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
  const ctx = new AudioContext();
  if (ctx.state === 'suspended') await ctx.resume();
  const src = ctx.createMediaStreamSource(stream);
  const an = ctx.createAnalyser();
  an.fftSize = 2048;
  src.connect(an);
  const buf = new Float32Array(an.fftSize);
  // Level only (dipDb): 8192 samples (~170 ms) still hold a dip after a dropped frame (gaps of 50-83 ms measured in e2e).
  const lv = ctx.createAnalyser();
  lv.fftSize = 8192;
  src.connect(lv);
  const lvBuf = new Float32Array(lv.fftSize);
  const subs = new Set<(f: AnalysedFrame) => void>();
  const bufSubs = new Set<(buf: Float32Array, sampleRate: number, t: number) => void>();
  // The wide analyser exists only while someone listens for buffers.
  let wide: AnalyserNode | null = null;
  let wideBuf: Float32Array<ArrayBuffer> | null = null;
  let raf = 0;
  let closed = false;
  let mask: DrumMask | null = null;
  let exclude: ((t: number) => Exclude | undefined) | null = null;

  // Audio clock at the previous analysed frame: the samples since then are where a short dip may hide.
  let lastAudioT: number | null = null;
  const tick = (): void => {
    if (closed) return;
    const now = performance.now() / 1000;
    // Duet listens to buffers only: without a frame subscriber the YIN analysis is skipped.
    if (subs.size > 0) {
      an.getFloatTimeDomainData(buf);
      lv.getFloatTimeDomainData(lvBuf);
      const audioT = ctx.currentTime;
      const span = lastAudioT === null ? 0 : Math.max(0, (audioT - lastAudioT) * ctx.sampleRate);
      lastAudioT = audioT;
      const f = analyseFrame(buf, ctx.sampleRate, now, resolveInstrument(inst, now), mask ?? undefined, exclude?.(now), span, lvBuf);
      subs.forEach((cb) => cb(f));
    }
    mask?.prune(performance.now() / 1000 - 1);
    if (wide && wideBuf && bufSubs.size > 0) {
      wide.getFloatTimeDomainData(wideBuf);
      bufSubs.forEach((cb) => cb(wideBuf!, ctx.sampleRate, now));
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  return {
    stream,
    frames(cb) {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    buffers(fftSize, cb) {
      if (!wide) {
        wide = ctx.createAnalyser();
        wide.fftSize = fftSize;
        wide.smoothingTimeConstant = 0;
        src.connect(wide);
        wideBuf = new Float32Array(fftSize);
      }
      bufSubs.add(cb);
      return () => bufSubs.delete(cb);
    },
    setMask(m) {
      mask = m;
    },
    setExclude(fn) {
      exclude = fn;
    },
    close() {
      if (closed) return;
      closed = true;
      cancelAnimationFrame(raf);
      subs.clear();
      bufSubs.clear();
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close().catch(() => undefined);
    },
  };
}

export function micErrorMessage(err: unknown): string {
  const name = err && typeof err === 'object' && 'name' in err ? String((err as { name: unknown }).name) : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return en.micDenied;
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return en.micMissing;
  return en.micOther;
}
