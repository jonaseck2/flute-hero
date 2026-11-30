import { SILENCE_DB } from './pitch';

export type Frame = { t: number; db: number; midi: number | null; cents: number };
export type TrackEvent = { type: 'onset'; t: number; midi: number } | { type: 'release'; t: number };

const MIN_MIDI = 60;
const MAX_MIDI = 86;
const REF_WINDOW_S = 0.3;

export class NoteTracker {
  private holdS: number;
  private dipDb: number;
  private dipWindowS: number;
  private silenceDb: number;

  private cur: number | null = null;
  private lastCurT = 0;
  private cand: number | null = null;
  private candStart = 0;
  private hist: { t: number; db: number }[] = [];
  private dipStart: number | null = null;
  private dipMin = 0;
  // Time of a dip-and-rise that waits for confirmation as a repeat, or null.
  private pendingT: number | null = null;

  constructor(opts: { holdMs?: number; dipDb?: number; dipWindowMs?: number; silenceDb?: number } = {}) {
    this.holdS = (opts.holdMs ?? 80) / 1000;
    this.dipDb = opts.dipDb ?? 6;
    this.dipWindowS = (opts.dipWindowMs ?? 150) / 1000;
    this.silenceDb = opts.silenceDb ?? SILENCE_DB;
  }

  current(): number | null {
    return this.cur;
  }

  push(f: Frame): TrackEvent[] {
    const out: TrackEvent[] = [];
    const pitched =
      f.midi !== null && f.db >= this.silenceDb && f.midi >= MIN_MIDI && f.midi <= MAX_MIDI;
    const midi = pitched ? f.midi : null;

    if (midi !== null && midi === this.cur) {
      this.cand = null;
      this.lastCurT = f.t;
      this.trackDip(f, true);
      if (this.pendingT !== null && f.t - this.pendingT >= this.holdS - 1e-9) {
        out.push({ type: 'onset', t: this.pendingT, midi });
        this.pendingT = null;
      }
      return out;
    }

    if (midi !== null) {
      if (midi !== this.cand) {
        this.cand = midi;
        this.candStart = f.t;
      }
      if (f.t - this.candStart >= this.holdS - 1e-9) {
        this.cur = midi;
        this.cand = null;
        this.lastCurT = f.t;
        this.hist = [{ t: f.t, db: f.db }];
        this.dipStart = null;
        this.pendingT = null;
        out.push({ type: 'onset', t: this.candStart, midi });
        return out;
      }
    } else {
      this.cand = null;
    }

    if (this.cur !== null) this.trackDip(f, false);

    if (this.cur !== null && f.t - this.lastCurT >= this.holdS - 1e-9) {
      this.cur = null;
      this.dipStart = null;
      this.pendingT = null;
      this.hist = [];
      out.push({ type: 'release', t: f.t });
    }
    return out;
  }

  // Called for every frame while a note is held, pitched or not. The reference level is the
  // maximum over the last 300 ms. A dip arms at >= dipDb below it. When, within dipWindow of
  // arming, a frame at the held pitch rises >= dipDb above the dip minimum, a repeat is pending.
  // push() fires it, backdated to the rise, once the held pitch has lasted holdMs from the rise.
  // A new pitch that becomes stable first drops it: the gap before a different note also dips,
  // and the first frame after the gap still reads the old pitch (the YIN window lags the level).
  private trackDip(f: Frame, atHeldPitch: boolean): void {
    while (this.hist.length > 0) {
      const oldest = this.hist[0];
      if (oldest === undefined || f.t - oldest.t <= REF_WINDOW_S + 1e-9) break;
      this.hist.shift();
    }
    if (this.dipStart !== null) {
      if (f.db < this.dipMin) this.dipMin = f.db;
      if (atHeldPitch && f.db >= this.dipMin + this.dipDb) {
        this.pendingT = f.t;
        this.hist = [{ t: f.t, db: f.db }];
        this.dipStart = null;
        return;
      }
      if (f.t - this.dipStart > this.dipWindowS) this.dipStart = null;
    } else if (this.hist.length > 0) {
      const ref = Math.max(...this.hist.map((h) => h.db));
      if (f.db <= ref - this.dipDb) {
        this.dipStart = f.t;
        this.dipMin = f.db;
      }
    }
    this.hist.push({ t: f.t, db: f.db });
  }
}
