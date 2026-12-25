import { articulationAt } from './articulation';
import { dipLevel, SILENCE_DB } from './pitch';

/**
 * `masked`: the frame falls in a drum-hit window. The tracker ignores it completely.
 * `dipDb`: the lowest 10 ms level since the previous frame (minLevelDb); the dip checks read it through dipLevel.
 * `strike`: how much a hammer strike stands out since the previous frame, in dB (strikeLevel). Piano only.
 */
export type Frame = { t: number; db: number; dipDb?: number; strike?: number; midi: number | null; cents: number; masked?: boolean };
/** A frame with its YIN clarity (0 when unpitched), as analyseFrame returns it. */
export type ToneFrame = Frame & { clarity: number };
/** `slur`: set (true) on a pitch-change onset that follows another note without a level dip (see articulationAt). Absent: tongued, a repeat or the first note. */
export type TrackEvent = { type: 'onset'; t: number; midi: number; slur?: boolean } | { type: 'release'; t: number };

// Default written range (soprano and tenor). Alto passes its own range, 65–91.
const RANGE: [number, number] = [60, 86];
const REF_WINDOW_S = 0.3;
// A new note's frames start this far before its onset, so an overblown attack (+12 for up to 80 ms,
// shorter than holdMs, so never an onset of its own) belongs to the note it precedes.
const ATTACK_LOOKBACK_S = 0.15;
// An onset this soon after another pitch's last frame is a pitch change, and its articulation is classified.
const SLUR_LOOKBACK_S = 0.15;
// Frames of the ended note kept for that (the reference window of articulationAt).
const SLUR_FRAMES_S = 0.2;

export class NoteTracker {
  private holdS: number;
  private dipDb: number;
  private dipWindowS: number;
  private silenceDb: number;
  private range: [number, number];

  private cur: number | null = null;
  private lastCurT = 0;
  private cand: number | null = null;
  private candStart = 0;
  private hist: { t: number; db: number }[] = [];
  private dipStart: number | null = null;
  private dipMin = 0;
  // Time of a dip-and-rise that waits for confirmation as a repeat, or null.
  private pendingT: number | null = null;
  // Frames of the held note since its onset; held[0..tail) ends with the last frame at the held pitch.
  private held: ToneFrame[] = [];
  private tail = 0;
  // Frames while no note is held (the last ATTACK_LOOKBACK_S), and the note the last push() ended.
  private idle: ToneFrame[] = [];
  // The note a release just ended: its pitch, last pitched frame time and its last frames, for classifying the next onset.
  private prev: { midi: number; lastT: number; frames: ToneFrame[] } | null = null;
  private ended: ToneFrame[] = [];

  /** `range` is the accepted written MIDI range; pitches outside it count as unpitched. */
  constructor(opts: { holdMs?: number; dipDb?: number; dipWindowMs?: number; silenceDb?: number; range?: [number, number] } = {}) {
    this.holdS = (opts.holdMs ?? 80) / 1000;
    this.dipDb = opts.dipDb ?? 6;
    this.dipWindowS = (opts.dipWindowMs ?? 150) / 1000;
    this.silenceDb = opts.silenceDb ?? SILENCE_DB;
    this.range = opts.range ?? RANGE;
  }

  current(): number | null {
    return this.cur;
  }

  /** Frames of the current note since its onset, attack frames included. Empty when no note is held. */
  heldFrames(): ToneFrame[] {
    return this.cur === null ? [] : [...this.held];
  }

  /** Frames of the note that the last push() ended (by an onset or a release), else empty. */
  endedFrames(): ToneFrame[] {
    return this.ended;
  }

  push(f: Frame | ToneFrame): TrackEvent[] {
    // A masked frame carries drum energy, not the player: no candidate, release or dip update.
    // `ended` belongs to the previous push only, so it clears on masked frames too.
    this.ended = [];
    if (f.masked) return [];
    const out: TrackEvent[] = [];
    const tf: ToneFrame = { ...f, clarity: 'clarity' in f ? f.clarity : 0 };
    if (this.cur !== null) this.held.push(tf);
    else {
      this.idle.push(tf);
      while (this.idle.length > 0 && tf.t - this.idle[0]!.t > ATTACK_LOOKBACK_S + 1e-9) this.idle.shift();
    }
    const pitched =
      f.midi !== null && f.db >= this.silenceDb && f.midi >= this.range[0] && f.midi <= this.range[1];
    const midi = pitched ? f.midi : null;

    if (midi !== null && midi === this.cur) {
      this.cand = null;
      this.lastCurT = f.t;
      this.trackDip(f, true);
      this.tail = this.held.length;
      if (this.pendingT !== null && f.t - this.pendingT >= this.holdS - 1e-9) {
        const rise = this.pendingT;
        out.push({ type: 'onset', t: rise, midi });
        this.ended = this.held.filter((x) => x.t < rise - 1e-9);
        this.held = this.held.filter((x) => x.t >= rise - 1e-9);
        this.tail = this.held.length;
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
        const from = this.candStart - ATTACK_LOOKBACK_S - 1e-9;
        let slur = false;
        if (this.cur !== null) {
          const idx = this.held.findIndex((x) => x.t >= this.candStart - 1e-9);
          slur = idx >= 0 && articulationAt(this.held, idx) === 'slurred';
          this.ended = this.held.slice(0, this.tail);
          this.held = this.held.slice(this.tail).filter((x) => x.t >= from);
        } else {
          // A pitch change releases the old note first (its last frame is 80 ms back when the new pitch has held 80 ms),
          // so an onset from idle shortly after another pitch's last frame is a pitch change too.
          const p = this.prev;
          if (p !== null && p.midi !== midi && this.candStart - p.lastT <= SLUR_LOOKBACK_S + 1e-9) {
            const all = [...p.frames, ...this.idle];
            const idx = all.findIndex((x) => x.t >= this.candStart - 1e-9);
            slur = idx >= 0 && articulationAt(all, idx) === 'slurred';
          }
          this.held = this.idle.filter((x) => x.t >= from);
          this.idle = [];
        }
        this.prev = null;
        this.tail = this.held.length;
        this.cur = midi;
        this.cand = null;
        this.lastCurT = f.t;
        this.hist = [{ t: f.t, db: f.db }];
        this.dipStart = null;
        this.pendingT = null;
        out.push(slur ? { type: 'onset', t: this.candStart, midi, slur: true } : { type: 'onset', t: this.candStart, midi });
        return out;
      }
    } else {
      this.cand = null;
    }

    if (this.cur !== null) this.trackDip(f, false);

    if (this.cur !== null && f.t - this.lastCurT >= this.holdS - 1e-9) {
      const endedMidi = this.cur;
      this.cur = null;
      this.dipStart = null;
      this.pendingT = null;
      this.hist = [];
      this.ended = this.held.slice(0, this.tail);
      this.prev = { midi: endedMidi, lastT: this.lastCurT, frames: this.ended.filter((x) => x.t >= this.lastCurT - SLUR_FRAMES_S) };
      this.idle = this.held.slice(this.tail);
      this.held = [];
      this.tail = 0;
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
      if (dipLevel(f) < this.dipMin) this.dipMin = dipLevel(f);
      if (atHeldPitch && f.db >= this.dipMin + this.dipDb) {
        this.pendingT = f.t;
        this.hist = [{ t: f.t, db: f.db }];
        this.dipStart = null;
        return;
      }
      if (f.t - this.dipStart > this.dipWindowS) this.dipStart = null;
    } else if (this.hist.length > 0) {
      const ref = Math.max(...this.hist.map((h) => h.db));
      if (dipLevel(f) <= ref - this.dipDb) {
        this.dipStart = f.t;
        this.dipMin = dipLevel(f);
      }
    }
    this.hist.push({ t: f.t, db: f.db });
  }
}
