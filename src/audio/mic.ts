import { analyseFrame, resolveInstrument, type AnalysedFrame, type InstrumentAt } from './analyse';
import type { DrumMask } from './drumMask';
import { en } from '../i18n/en';
import { SOPRANO } from '../song/instruments';

export type Mic = { stream: MediaStream; frames(cb: (f: AnalysedFrame) => void): () => void; setMask(mask: DrumMask | null): void; close(): void };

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
  const subs = new Set<(f: AnalysedFrame) => void>();
  let raf = 0;
  let closed = false;
  let mask: DrumMask | null = null;

  const tick = (): void => {
    if (closed) return;
    an.getFloatTimeDomainData(buf);
    const now = performance.now() / 1000;
    const f = analyseFrame(buf, ctx.sampleRate, now, resolveInstrument(inst, now), mask ?? undefined);
    mask?.prune(performance.now() / 1000 - 1);
    subs.forEach((cb) => cb(f));
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  return {
    stream,
    frames(cb) {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    setMask(m) {
      mask = m;
    },
    close() {
      if (closed) return;
      closed = true;
      cancelAnimationFrame(raf);
      subs.clear();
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
