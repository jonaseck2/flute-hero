import { yin } from './yin';
import { freqToWritten, levelDb, SILENCE_DB } from './pitch';
import type { Frame } from './tracker';
import { sv } from '../i18n/sv';

export type Mic = { frames(cb: (f: Frame) => void): () => void; close(): void };

/** Opens the microphone with all browser processing off (spike settings). Call from a user gesture. */
export async function openMic(): Promise<Mic> {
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
  const subs = new Set<(f: Frame) => void>();
  let raf = 0;
  let closed = false;

  const tick = (): void => {
    if (closed) return;
    an.getFloatTimeDomainData(buf);
    const db = levelDb(buf, ctx.sampleRate);
    let midi: number | null = null;
    let cents = 0;
    if (db >= SILENCE_DB) {
      const r = yin(buf, ctx.sampleRate);
      if (r) ({ midi, cents } = freqToWritten(r.freq));
    }
    const f: Frame = { t: performance.now() / 1000, db, midi, cents };
    subs.forEach((cb) => cb(f));
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  return {
    frames(cb) {
      subs.add(cb);
      return () => subs.delete(cb);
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
  if (name === 'NotAllowedError' || name === 'SecurityError') return sv.micDenied;
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return sv.micMissing;
  return sv.micOther;
}
