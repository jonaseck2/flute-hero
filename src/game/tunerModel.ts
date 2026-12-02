import type { AnalysedFrame } from '../audio/analyse';
import { TONE } from './toneConfig';

export type TunerState = { midi: number | null; cents: number; hz: number; wobble: number; steady: boolean; level: 'idle' | 'sounding' };

/** Median over this many of the latest voiced frames gives the cents. */
const MEDIAN_FRAMES = 8;
/** Frames in a row at one other note before the display changes note. */
const SWITCH_FRAMES = 3;
/** A frame within this many cents of the shown note still belongs to it (50 cents is the rounding edge, 10 more is the hysteresis). */
const HOLD_CENTS = 60;
/** Seconds of voiced frames behind the wobble. */
const WOBBLE_S = 1;
/** Seconds without a voiced frame before the tuner goes idle. */
const IDLE_S = 0.3;

const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

/** Written pitch, sharps only: 79 is "G5", 78 is "F♯5". */
export function noteName(midi: number): string {
  return `${NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

const IDLE: TunerState = { midi: null, cents: 0, hz: 0, wobble: 0, steady: false, level: 'idle' };

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/** `writtenOffset`: semitones from written to sounding pitch (12 for soprano, 0 for alto and tenor). */
export function createTuner(opts: { writtenOffset?: number } = {}): { push(f: AnalysedFrame): TunerState; reset(): void } {
  const offset = opts.writtenOffset ?? 12;
  let cur: number | null = null;
  let win: { t: number; rel: number }[] = []; // cents relative to `cur`
  let cand: { midi: number; frames: { t: number; cents: number }[] } | null = null;
  let lastVoiced = -Infinity;

  const reset = () => {
    cur = null;
    win = [];
    cand = null;
    lastVoiced = -Infinity;
  };

  const state = (): TunerState => {
    if (cur === null || win.length === 0) return IDLE;
    const cents = median(win.slice(-MEDIAN_FRAMES).map((w) => w.rel));
    const mean = win.reduce((a, w) => a + w.rel, 0) / win.length;
    const wobble = Math.sqrt(win.reduce((a, w) => a + (w.rel - mean) ** 2, 0) / win.length);
    return { midi: cur, cents, hz: 440 * 2 ** ((cur + offset - 69 + cents / 100) / 12), wobble, steady: wobble <= TONE.wobble, level: 'sounding' };
  };

  return {
    reset,
    push(f) {
      if (f.midi === null) {
        if (f.t - lastVoiced >= IDLE_S) reset();
        return state();
      }
      lastVoiced = f.t;
      const midi = f.midi;
      const rel = cur === null ? Infinity : (midi - cur) * 100 + f.cents;
      if (Math.abs(rel) <= HOLD_CENTS) {
        cand = null;
        win.push({ t: f.t, rel });
      } else {
        if (cand && cand.midi === midi) cand.frames.push({ t: f.t, cents: f.cents });
        else cand = { midi, frames: [{ t: f.t, cents: f.cents }] };
        if (cand.frames.length >= SWITCH_FRAMES) {
          cur = midi;
          win = cand.frames.map((c) => ({ t: c.t, rel: c.cents }));
          cand = null;
        }
      }
      win = win.filter((w) => f.t - w.t <= WOBBLE_S);
      return state();
    },
  };
}
