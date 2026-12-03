import { NoteTracker } from '../audio/tracker';
import { dipLevel, freqToWritten } from '../audio/pitch';
import type { AnalysedFrame } from '../audio/analyse';
import { fitOctaves, type Instrument } from '../song/instruments';
import type { Song } from '../song/types';
import { PlayAlong, type GradedJudgement, type PlayAlongOptions, type RunSummary } from './playalong';

/** One analysis instrument for a whole team: the widest search band and the union of the written ranges. */
export function teamInstrument(insts: Instrument[]): Instrument {
  const first = insts[0]!;
  return {
    ...first,
    fmin: Math.min(...insts.map((i) => i.fmin)),
    fmax: Math.max(...insts.map((i) => i.fmax)),
    range: [Math.min(...insts.map((i) => i.range[0])), Math.max(...insts.map((i) => i.range[1]))],
    writtenOffset: first.writtenOffset,
    fingering: first.fingering,
  };
}

/** A level drop this far below the last 300 ms maximum counts as an attempt at a new note (the tracker's dip is 6 dB; two voices blur it). */
const DIP_DB = 3;
const DIP_REF_S = 0.3;
/** Evidence older than the timing window plus the Close window can no longer matter. */
const EVIDENCE_KEEP_S = 1;

/**
 * The tracker's accepted band: the union range widened by an octave each way (a tenor next to a soprano analyses 12
 * below, with the soprano's written offset), cut to the pitches the analysis instrument's YIN band can report.
 */
export function teamTrackerRange(inst: Instrument): [number, number] {
  const [lo, hi] = inst.range;
  const reachLo = Math.round(freqToWritten(inst.fmin, inst.writtenOffset).midi);
  const reachHi = Math.round(freqToWritten(inst.fmax, inst.writtenOffset).midi);
  return [Math.max(lo - 12, reachLo), Math.min(hi + 12, reachHi)];
}

/**
 * Judges Team: everyone plays the melody together. One tracker over the union range and one octave-folding
 * `PlayAlong` over player 1's fitted song, so a recorder an octave away, or a second voice, still hits.
 */
export class TeamSession {
  readonly instrument: Instrument;
  private tracker: NoteTracker;
  private engine: PlayAlong;
  // Clock times of recent onsets and level dips: evidence that the player attempted a note.
  private evidence: number[] = [];
  private levels: { t: number; db: number }[] = [];

  /** `t` is frame-clock seconds and `t0` the clock time of beat 0. */
  constructor(song: Song, insts: Instrument[], tempo: number, opts: PlayAlongOptions, private t0: number) {
    this.instrument = teamInstrument(insts);
    // The folded judge accepts a voice an octave away, so the tracker must too: a tenor next to a soprano analyses 12 below `range`.
    this.tracker = new NoteTracker({ range: teamTrackerRange(this.instrument) });
    this.engine = new PlayAlong(fitOctaves(song, insts[0]!).song, tempo, { ...opts, octaveFold: true });
  }

  push(f: AnalysedFrame): GradedJudgement[] {
    const out: GradedJudgement[] = [];
    if (!f.masked) this.trackLevel(f);
    while (this.evidence.length > 0 && f.t - this.evidence[0]! > EVIDENCE_KEEP_S) this.evidence.shift();
    for (const e of this.tracker.push(f)) {
      if (e.type === 'onset') this.evidence.push(e.t);
      const j = this.engine.onEvent(e, e.t - this.t0);
      if (j) out.push(j);
    }
    // The sustain fallback trusts the tracker's confirmed pitch, not a single frame: a glide through the pitch class credits nothing.
    const cur = this.tracker.current();
    if (cur !== null && f.midi !== null && !f.masked && (f.midi - cur) % 12 === 0) {
      const j = this.engine.onSustain(cur, f.t - this.t0, this.evidence.map((t) => t - this.t0));
      if (j) out.push(j);
    }
    return out;
  }

  private trackLevel(f: AnalysedFrame): void {
    while (this.levels.length > 0 && f.t - this.levels[0]!.t > DIP_REF_S + 1e-9) this.levels.shift();
    if (this.levels.length > 0 && dipLevel(f) <= Math.max(...this.levels.map((l) => l.db)) - DIP_DB) this.evidence.push(f.t);
    this.levels.push({ t: f.t, db: f.db });
  }

  tick(t: number): number[] {
    return this.engine.tick(t - this.t0);
  }

  done(t: number): boolean {
    return this.engine.done(t - this.t0);
  }

  summary(): RunSummary {
    return this.engine.summary();
  }
}
