// Duet: every player plays their own part at once. One microphone, one score-informed DuetJudge on raw
// 4096-sample buffers, one grade stream, combo and tally per part.
import { Combo, POINTS, gradeTiming, masteryOf, type Grade, type GradedJudgement, type PlayAlongOptions, type RunSummary } from '../game/grading';
import { Tally } from '../game/score';
import { fitOctaves, type Instrument } from '../song/instruments';
import type { Song } from '../song/types';
import { DuetJudge, type NoteVerdict, type PartNote } from './judge';

/** A note without a trustworthy own onset takes the nearest mix onset this close to its note time. */
const ONSET_NEAR_S = 0.25;
// Same tempo clamp as PlayAlong.
const clampTempo = (t: number): number => Math.min(1.5, Math.max(0.5, t));

type PartState = {
  song: Song;
  combo: Combo;
  score: number;
  grades: (Grade | null)[];
  firstTry: boolean[];
  dts: number[];
};

export class DuetSession {
  private readonly fitted: Song[];
  private readonly state: PartState[];
  private readonly notes: PartNote[];
  private readonly factor: number;
  private judge: DuetJudge | null = null;
  private onsets: number[] = [];
  private pendingMissed: number[][];
  private received = 0;
  private lastEnd = 0;

  /** `t` in `push`/`tick`/`done` is frame-clock seconds and `t0` the clock time of beat 0. Part p is played on `insts[p]`. */
  constructor(parts: Song[], insts: Instrument[], private tempo: number, private opts: PlayAlongOptions, private t0: number) {
    this.factor = clampTempo(tempo);
    this.fitted = parts.map((p, i) => fitOctaves(p, insts[i]!).song);
    this.state = this.fitted.map((song) => ({
      song,
      combo: new Combo(),
      score: 0,
      grades: new Array<Grade | null>(song.notes.length).fill(null),
      firstTry: new Array<boolean>(song.notes.length).fill(false),
      dts: [],
    }));
    this.pendingMissed = parts.map(() => []);
    this.notes = this.fitted.flatMap((song, part) =>
      song.notes.map((n, index) => ({
        part, index,
        sounding: n.midi - insts[part]!.writtenOffset,
        t: this.beatTime(song, n.beat),
        dur: (n.beats * 60) / (song.bpm * this.factor),
      })),
    );
    for (const n of this.notes) this.lastEnd = Math.max(this.lastEnd, n.t + n.dur);
  }

  private beatTime(song: Song, beat: number): number {
    return (beat * 60) / (song.bpm * this.factor);
  }

  private noteTime(part: number, index: number): number {
    return this.beatTime(this.state[part]!.song, this.state[part]!.song.notes[index]!.beat);
  }

  /** `buf` holds the newest 4096 samples at `sampleRate`. */
  push(buf: Float32Array, sampleRate: number, t: number): { part: number; j: GradedJudgement }[] {
    if (!this.judge) this.judge = new DuetJudge(this.notes, sampleRate);
    const songTime = t - this.t0 - this.opts.latencyMs / 1000;
    const verdicts = this.judge.push(buf, songTime);
    this.received += verdicts.length;
    // Onsets first: a collision-credited note looks for the nearest one among the verdicts closing together.
    for (const v of verdicts) if (v.onsetT !== null) this.onsets.push(v.onsetT);
    const out: { part: number; j: GradedJudgement }[] = [];
    for (const v of verdicts) {
      const j = this.judgement(v);
      if (j) out.push({ part: v.part, j });
    }
    return out;
  }

  /** A note missed from silence returns null (it reaches the player through `tick`, as in PlayAlong). */
  private judgement(v: NoteVerdict): GradedJudgement | null {
    const st = this.state[v.part]!;
    const expected = st.song.notes[v.index]!.midi;
    const multiplier = st.combo.multiplier;
    if (v.verdict !== 'hit') {
      st.combo.miss();
      this.pendingMissed[v.part]!.push(v.index);
      if (v.verdict === 'missed') return null;
      // The judge does not report which pitch was played: the judgement carries the expected one.
      return { kind: 'wrong', index: v.index, expected, played: expected, firstTry: false, grade: null, points: 0, multiplier };
    }
    const noteT = this.noteTime(v.part, v.index);
    let onset = v.onsetT;
    // No own onset, or one more than the near window away (a neighbour's partial can hold the steepest rise
    // late in the window): the note takes the nearest mix onset, else its own time. A correct note is never
    // graded Close because the envelope was ambiguous.
    if (onset === null || Math.abs(onset - noteT) > ONSET_NEAR_S) {
      let best: number | null = null;
      for (const o of this.onsets) if (Math.abs(o - noteT) <= ONSET_NEAR_S && (best === null || Math.abs(o - noteT) < Math.abs(best - noteT))) best = o;
      onset = best ?? noteT;
    }
    const dt = onset - noteT;
    const grade = gradeTiming(Math.abs(dt) * 1000, this.opts.perfectMs) ?? 'close';
    const scored = grade !== 'close';
    const points = POINTS[grade] * multiplier;
    st.score += points;
    st.combo.hit(grade);
    st.grades[v.index] = grade;
    st.firstTry[v.index] = scored;
    st.dts.push(dt * 1000);
    return { kind: scored ? 'hit' : 'close', index: v.index, expected, played: expected, firstTry: scored, grade, points, multiplier };
  }

  /** Notes that missed (silence or a wrong note) since the last call, per part. */
  tick(_t: number): { part: number; missed: number[] }[] {
    const out: { part: number; missed: number[] }[] = [];
    this.pendingMissed.forEach((m, part) => {
      if (m.length > 0) out.push({ part, missed: m.splice(0) });
    });
    return out;
  }

  done(t: number): boolean {
    const songTime = t - this.t0 - this.opts.latencyMs / 1000;
    return this.received >= this.notes.length || songTime > this.lastEnd + 0.5;
  }

  summaries(): RunSummary[] {
    return this.state.map((st) => {
      const tally = new Tally(st.song.notes.length);
      st.firstTry.forEach((ft) => tally.record(ft));
      return {
        ...tally.result(),
        score: st.score,
        bestCombo: st.combo.best,
        grades: [...st.grades],
        mastery: masteryOf(st.grades),
        dts: [...st.dts],
      };
    });
  }
}
