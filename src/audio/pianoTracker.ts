import type { Instrument } from '../song/instruments';
import { STRIKE_DB } from './strike';
import { NoteTracker, type Frame, type ToneFrame, type TrackEvent } from './tracker';

/** How far before an onset its strike may lie. The onset is dated to the first stable pitch, after the hammer noise. */
const BEFORE_S = 0.25;
const AFTER_S = 0.12;
/** One strike spans a few frames. */
const SAME_STRIKE_S = 0.08;
/**
 * A strike this strong on a key that keeps ringing is a repeat even without a dip in level: a quick repeat has none.
 * Weaker rises also come from voices in the room, so they only confirm a dip.
 */
export const REPEAT_DB = 8;
/** The same pitch must sound for this many frames, and this long after the strike, else the strike was a new key. */
const RING_FRAMES = 4;
const RING_S = 0.1;

/**
 * NoteTracker for a struck string. Ringing strings and voices in the room make the level dip and rise, which the
 * tracker reads as a repeat. Here the same pitch counts again only with a hammer strike of its own.
 */
export class PianoTracker extends NoteTracker {
  private last: number | null = null;
  private usedT = -Infinity;
  private strikes: number[] = [];
  private hard: number | null = null;
  private ring = 0;

  constructor(opts: ConstructorParameters<typeof NoteTracker>[0] = {}, private readonly repeatDb = REPEAT_DB) {
    super(opts);
  }

  override push(f: Frame | ToneFrame): TrackEvent[] {
    if ((f.strike ?? 0) >= STRIKE_DB) this.strikes.push(f.t);
    while (this.strikes.length > 0 && f.t - this.strikes[0]! > 1) this.strikes.shift();
    if ((f.strike ?? 0) >= this.repeatDb && f.t > this.usedT + SAME_STRIKE_S) this.hard ??= f.t;
    const out = super.push(f).filter((e) => {
      if (e.type !== 'onset') return true;
      const near = this.strikes.filter((t) => t > this.usedT + SAME_STRIKE_S && t > e.t - BEFORE_S && t < e.t + AFTER_S);
      if (e.midi === this.last && near.length === 0) return false;
      this.last = e.midi;
      this.usedT = near.at(-1) ?? e.t;
      this.hard = null;
      return true;
    });
    this.ring = f.midi !== null && f.midi === this.last && this.current() === this.last ? this.ring + 1 : 0;
    if (this.hard !== null && out.length === 0 && f.t - this.hard >= RING_S && this.ring >= RING_FRAMES) {
      out.push({ type: 'onset', t: this.hard, midi: this.last! });
      this.usedT = this.hard;
      this.hard = null;
    } else if (this.hard !== null && f.t - this.hard > 2 * RING_S) this.hard = null;
    return out;
  }
}

/** The tracker for an instrument: strike-gated for a piano. */
export function createTracker(inst: Pick<Instrument, 'range' | 'struck'>): NoteTracker {
  return inst.struck ? new PianoTracker({ range: inst.range }) : new NoteTracker({ range: inst.range });
}
