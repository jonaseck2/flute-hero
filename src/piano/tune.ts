import { octaveCheck } from './plan';

/** Middle C first, then keys spread over the octave most songs use. */
export const TUNE_KEYS = [60, 64, 67, 72] as const;
/** Frames of steady pitch that make one reading (0.25 s at 60 fps). */
const STEADY = 15;
const STEADY_SEMIS = 0.35;
/** The keys of one piano agree within this many semitones, else a wrong key was pressed. */
const SPREAD_SEMIS = 0.6;

export type TuneHint = 'low' | 'high' | 'mismatch' | null;
export type TuneState = { step: number; hint: TuneHint; cents: number | null };

/**
 * Reads the piano's tuning from four named keys. A whole octave off is the wrong key and gets a hint, never an offset
 * (parent's rule). Feed the sounding pitch of each frame in MIDI with decimals, or null.
 */
export class PianoTuner {
  private offsets: number[] = [];
  private run: number[] = [];
  private octave: { dir: 'low' | 'high'; n: number } | null = null;
  private hint: TuneHint = null;
  private cents: number | null = null;

  state(): TuneState {
    return { step: this.offsets.length, hint: this.hint, cents: this.cents };
  }

  push(midi: number | null): TuneState {
    if (this.cents !== null) return this.state();
    const at = midi === null ? null : this.place(midi);
    if (at === 'low' || at === 'high') {
      this.octave = this.octave?.dir === at ? { dir: at, n: this.octave.n + 1 } : { dir: at, n: 1 };
      if (this.octave.n >= STEADY) this.hint = at;
    } else this.octave = null;
    if (typeof at !== 'number') {
      this.run = [];
      return this.state();
    }
    if (this.run.length > 0 && Math.abs(at - this.run[0]!) > STEADY_SEMIS) this.run = [];
    this.run.push(at);
    if (this.run.length >= STEADY) {
      this.offsets.push(median(this.run));
      this.run = [];
      this.hint = null;
      if (this.offsets.length === TUNE_KEYS.length) this.finish();
    }
    return this.state();
  }

  /** The offset in semitones from the asked key, or where the player's hand is, or null for another key. */
  private place(midi: number): number | 'low' | 'high' | null {
    const d = midi - TUNE_KEYS[this.offsets.length]!;
    const first = this.offsets[0];
    if (first === undefined) {
      const c = octaveCheck(midi);
      return c === 'ok' ? d : c === 'other' ? null : c;
    }
    const near = (x: number): boolean => Math.abs(x - first) <= 1.05;
    return near(d) ? d : near(d + 12) ? 'low' : near(d - 12) ? 'high' : null;
  }

  private finish(): void {
    if (Math.max(...this.offsets) - Math.min(...this.offsets) > SPREAD_SEMIS) {
      this.offsets = [];
      this.hint = 'mismatch';
      return;
    }
    this.cents = Math.round(median(this.offsets) * 100);
  }
}

function median(v: number[]): number {
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}
