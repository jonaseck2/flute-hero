import { NoteTracker } from '../audio/tracker';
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

/**
 * Judges Team: everyone plays the melody together. One tracker over the union range and one octave-folding
 * `PlayAlong` over player 1's fitted song, so a recorder an octave away, or a second voice, still hits.
 */
export class TeamSession {
  readonly instrument: Instrument;
  private tracker: NoteTracker;
  private engine: PlayAlong;

  /** `t` is frame-clock seconds and `t0` the clock time of beat 0. */
  constructor(song: Song, insts: Instrument[], tempo: number, opts: PlayAlongOptions, private t0: number) {
    this.instrument = teamInstrument(insts);
    // The folded judge accepts a voice an octave away, so the tracker must too: a tenor next to a soprano analyses 12 below `range`.
    const [lo, hi] = this.instrument.range;
    this.tracker = new NoteTracker({ range: [lo - 12, hi + 12] });
    this.engine = new PlayAlong(fitOctaves(song, insts[0]!).song, tempo, { ...opts, octaveFold: true });
  }

  push(f: AnalysedFrame): GradedJudgement[] {
    const out: GradedJudgement[] = [];
    for (const e of this.tracker.push(f)) {
      const j = this.engine.onEvent(e, e.t - this.t0);
      if (j) out.push(j);
    }
    if (f.midi !== null && !f.masked) {
      const j = this.engine.onSustain(f.midi, f.t - this.t0);
      if (j) out.push(j);
    }
    return out;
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
