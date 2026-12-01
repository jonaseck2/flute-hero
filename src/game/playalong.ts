import type { Song, Result } from '../song/types';
import type { TrackEvent } from '../audio/tracker';
import { Tally } from './score';
import { Combo, POINTS, gradeTiming, masteryOf, type Grade, type GradedJudgement, type PlayAlongOptions, type RunSummary } from './grading';

const WINDOW_S = 0.25;
const CLOSE_S = 0.4;
/**
 * Team: a due note still unresolved this long after its time counts as hit when its pitch is sounding. A tracker onset
 * at or before GREAT_MAX_S (the latest Great, see gradeTiming) scores better than Good, so the fallback waits that
 * long plus one frame (FRAME_S). Later onsets grade Good (to 250 ms) or Close, never better than the fallback.
 * Waiting for the whole window (250 ms) plus the tracker's 80 ms hold would leave a note shorter than 0.35 s no sounding
 * pitch to credit: measured, three repeats of farandole at tempo 0.85 go unjudged.
 */
const GREAT_MAX_S = 0.2;
const FRAME_S = 0.02;
const SUSTAIN_S = GREAT_MAX_S + FRAME_S;

export class PlayAlong {
  private factor: number;
  private resolved: boolean[];
  private missed: boolean[];
  private firstTry: boolean[];
  private hitAt: number[];
  private grades: (Grade | null)[];
  private combo = new Combo();
  private score = 0;
  private dts: number[] = [];
  private opts: PlayAlongOptions;
  private lastOnset: number | null = null;
  constructor(private song: Song, tempoFactor: number, opts?: PlayAlongOptions) {
    this.opts = opts ?? { perfectMs: 100, latencyMs: 0 };
    this.factor = Math.min(1.5, Math.max(0.5, tempoFactor));
    const n = song.notes.length;
    this.resolved = new Array(n).fill(false);
    this.missed = new Array(n).fill(false);
    this.firstTry = new Array(n).fill(false);
    this.hitAt = new Array(n).fill(-Infinity);
    this.grades = new Array(n).fill(null);
  }
  /** Semitone distance between two pitches, folded to the pitch-class distance (0..6) when `octaveFold` is on. */
  private distance(a: number, b: number): number {
    const d = Math.abs(a - b);
    if (!this.opts.octaveFold) return d;
    const m = d % 12;
    return Math.min(m, 12 - m);
  }
  noteTime(i: number): number {
    return (this.song.notes[i]!.beat * 60) / (this.song.bpm * this.factor);
  }
  private judged(
    kind: GradedJudgement['kind'], index: number, expected: number, played: number, firstTry: boolean,
    grade: Grade | null, scored: boolean,
  ): GradedJudgement {
    const multiplier = this.combo.multiplier;
    const points = scored && grade ? POINTS[grade] * multiplier : 0;
    this.score += points;
    if (scored && grade) this.combo.hit(grade);
    return { kind, index, expected, played, firstTry, grade, points, multiplier };
  }
  onEvent(e: TrackEvent, rawSongTime: number): GradedJudgement | null {
    if (e.type !== 'onset') return null;
    const prev = this.lastOnset;
    this.lastOnset = e.midi;
    const songTime = rawSongTime - this.opts.latencyMs / 1000;
    let hit = -1;
    let near = -1;
    let late = -1;
    let neighbour = -1;
    for (let i = 0; i < this.song.notes.length; i++) {
      if (this.resolved[i]) continue;
      const d = Math.abs(songTime - this.noteTime(i));
      const semis = this.distance(this.song.notes[i]!.midi, e.midi);
      const dtSigned = songTime - this.noteTime(i);
      if (semis === 0 && dtSigned > WINDOW_S && dtSigned <= CLOSE_S && late < 0) late = i;
      if (d > WINDOW_S) continue;
      if (near < 0 || d < Math.abs(songTime - this.noteTime(near))) near = i;
      // Earliest unresolved note of this pitch: a late first note must not take the second one's slot.
      if (hit < 0 && semis === 0) hit = i;
      if (semis >= 1 && semis <= 2 && (neighbour < 0 || d < Math.abs(songTime - this.noteTime(neighbour)))) neighbour = i;
    }
    if (hit >= 0) {
      const dt = songTime - this.noteTime(hit);
      const grade = gradeTiming(Math.abs(dt) * 1000, this.opts.perfectMs)!;
      const ft = !this.missed[hit];
      this.resolved[hit] = true;
      this.hitAt[hit] = songTime;
      this.firstTry[hit] = ft;
      this.grades[hit] = grade;
      this.dts.push((rawSongTime - this.noteTime(hit)) * 1000);
      return this.judged('hit', hit, e.midi, e.midi, ft, grade, true);
    }
    // A re-onset of a note hit within the last window is not a wrong note for the pending neighbour.
    const again = this.song.notes.some(
      (n, i) => this.distance(n.midi, e.midi) === 0 && songTime - this.hitAt[i]! >= 0 && songTime - this.hitAt[i]! <= WINDOW_S + 1e-9,
    );
    if (again) return null;
    if (late >= 0) {
      // Right pitch 250-400 ms off, no unresolved note of that pitch inside its own window: resolves as Close.
      this.resolved[late] = true;
      this.hitAt[late] = songTime;
      this.grades[late] = 'close';
      return this.judged('close', late, e.midi, e.midi, false, 'close', true);
    }
    // Two voices a few cents apart beat, and each dip is a new onset of the pitch already sounding. With
    // octaveFold (Team) such a repeat that matches no open note is not a wrong note for the next one.
    if (this.opts.octaveFold && prev !== null && this.distance(prev, e.midi) === 0) return null;
    if (neighbour >= 0) {
      // A neighbouring pitch: shown as Close, scores nothing, leaves the note open, breaks its first try.
      this.missed[neighbour] = true;
      return this.judged('close', neighbour, this.song.notes[neighbour]!.midi, e.midi, false, 'close', false);
    }
    if (near >= 0) {
      this.missed[near] = true;
      return this.judged('wrong', near, this.song.notes[near]!.midi, e.midi, false, null, false);
    }
    return null;
  }
  /**
   * Team only (`octaveFold`). Voices that overlap fill the dip between two equal notes, so the tracker sees
   * no onset for the repeat. When the pitch of the oldest due note is sounding `SUSTAIN_S` after its time, that note
   * counts as hit (Good): under doubt a correct note is not a miss. `evidenceRaw` lists the times (same clock as
   * `rawSongTime`) the player showed an attempt: a tracker onset or a level dip. The note needs one within its timing
   * window and later than the hit of any earlier note of the same pitch class. A note held through a repeated
   * pitch has none, so the repeat stays open and becomes a Miss.
   */
  onSustain(midi: number, rawSongTime: number, evidenceRaw: readonly number[]): GradedJudgement | null {
    if (!this.opts.octaveFold) return null;
    const songTime = rawSongTime - this.opts.latencyMs / 1000;
    const evidence = evidenceRaw.map((t) => t - this.opts.latencyMs / 1000);
    for (let i = 0; i < this.song.notes.length; i++) {
      if (this.resolved[i]) continue;
      const late = songTime - this.noteTime(i);
      if (late < SUSTAIN_S || late > CLOSE_S) continue;
      if (this.distance(this.song.notes[i]!.midi, midi) !== 0) continue;
      const attempted = evidence.some((ev) => {
        if (Math.abs(ev - this.noteTime(i)) > WINDOW_S + 1e-9) return false;
        return !this.song.notes.some((n, k) => k !== i && this.resolved[k] && this.distance(n.midi, midi) === 0 && ev <= this.hitAt[k]!);
      });
      if (!attempted) continue;
      const ft = !this.missed[i];
      this.resolved[i] = true;
      // The note's own time, so the onset the tracker confirms a moment later counts as a re-onset of a hit note, not a wrong one.
      this.hitAt[i] = this.noteTime(i);
      this.firstTry[i] = ft;
      this.grades[i] = 'good';
      return this.judged('hit', i, midi, midi, ft, 'good', true);
    }
    return null;
  }
  tick(rawSongTime: number): number[] {
    const songTime = rawSongTime - this.opts.latencyMs / 1000;
    const out: number[] = [];
    for (let i = 0; i < this.song.notes.length; i++) {
      if (!this.resolved[i] && songTime > this.noteTime(i) + CLOSE_S) {
        this.resolved[i] = true;
        this.combo.miss();
        out.push(i);
      }
    }
    return out;
  }
  done(rawSongTime: number): boolean {
    const songTime = rawSongTime - this.opts.latencyMs / 1000;
    const n = this.song.notes.length;
    return n === 0 || songTime > this.noteTime(n - 1) + CLOSE_S || this.resolved.every(Boolean);
  }
  result(): Result {
    const t = new Tally(this.song.notes.length);
    // Unresolved notes count as not first-try.
    this.firstTry.forEach((ft) => t.record(ft));
    return t.result();
  }
  summary(): RunSummary {
    return {
      ...this.result(),
      score: this.score,
      bestCombo: this.combo.best,
      grades: [...this.grades],
      mastery: masteryOf(this.grades),
      dts: [...this.dts],
    };
  }
}

export type { GradedJudgement, PlayAlongOptions, RunSummary };
