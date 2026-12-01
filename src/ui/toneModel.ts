import type { ToneFrame } from '../audio/tracker';
import type { Grade } from '../game/grading';
import { isClean, toneOf, type ToneSample } from '../game/tone';
import { statsOfRun, type RunJudgement } from '../game/runStats';
import type { NoteStat } from '../game/weakness';
import type { Mode, Note } from '../song/types';

/**
 * Semitones from the stored song to the notes played, for RunToneLog. A drill's shift is already the total.
 * Otherwise the user key and the instrument fit add up. Stats are kept in the stored song's pitch.
 */
export const statsShift = (keyShift: number, fitShift: number, isDrill: boolean): number =>
  isDrill ? fitShift : keyShift + fitShift;

/**
 * Tone and note stats of one run. The note that a hit starts owns the frames the tracker hands over
 * when that note ends (NoteTracker.endedFrames). A wrong note or a release clears the owner.
 * Call onEnded before the events of the same push(): the ended frames belong to the earlier note.
 */
export class RunToneLog {
  private owner: number | null = null;
  private judged: RunJudgement[] = [];
  private tone: (ToneSample | null)[];

  /** `shift` is the fit transposition of `notes`; stats are stored in original (stored-song) pitch. */
  constructor(private notes: Note[], private shift = 0) {
    this.tone = notes.map(() => null);
  }

  /** `slur`: the onset that hit the note was detected slurred (TrackEvent.slur). */
  onHit(index: number, grade: Grade | null, dtMs: number | null, firstTry: boolean, slur = false): void {
    this.owner = index;
    const midi = this.notes[index]!.midi;
    this.judged.push({ kind: 'hit', index, expected: midi, played: midi, firstTry, grade, points: 0, multiplier: 1, dtMs, slur });
  }

  onWrong(): void {
    this.owner = null;
  }

  onRelease(): void {
    this.owner = null;
  }

  /** The note the frames belong to and whether it was clean, or null when no judged note owns them. */
  onEnded(frames: ToneFrame[]): { index: number; clean: boolean } | null {
    const i = this.owner;
    if (i === null || frames.length === 0) return null;
    const s = toneOf(frames);
    if (s.midi !== this.notes[i]!.midi) return null;
    this.tone[i] = s;
    this.owner = null;
    return { index: i, clean: isClean(s) };
  }

  samples(): ToneSample[] {
    return this.tone.filter((s): s is ToneSample => s !== null);
  }

  /** Note stats of the run, built by statsOfRun in the stored song's pitch. */
  stats(mode: Mode): NoteStat[] {
    return statsOfRun({ notes: this.notes }, this.judged, this.tone, mode, this.shift);
  }
}

/** Share of clean notes in percent, rounded. null when no note has a tone. */
export function tonePct(samples: ToneSample[]): number | null {
  if (samples.length === 0) return null;
  return Math.round((100 * samples.filter(isClean).length) / samples.length);
}

/** Transition drill: tempo +10 % after each unit played all on the first try, at most `max` steps. */
export class TempoSteps {
  private steps = 0;
  private unitClean = true;
  constructor(private unit: number, private base: number, private max = 3) {}
  /** The new tempo factor when this hit completes a clean unit and a step is left, else null. */
  onHit(index: number, firstTry: boolean): number | null {
    if (!firstTry) this.unitClean = false;
    if (index % this.unit !== this.unit - 1) return null;
    const clean = this.unitClean;
    this.unitClean = true;
    if (!clean || this.steps >= this.max) return null;
    this.steps++;
    return this.base * 1.1 ** this.steps;
  }
}

/** Cents from the target note (across semitones). null when silent or more than 150 cents away. */
export function needleCents(f: { midi: number | null; cents: number }, target: number): number | null {
  if (f.midi === null) return null;
  const c = (f.midi - target) * 100 + f.cents;
  return Math.abs(c) > 150 ? null : c;
}

const GRACE_S = 0.3;

/** Air-needle hold: `holdS` seconds inside ±band cents. A slip shorter than 0.3 s does not restart it. */
export class AirHold {
  private start: number | null = null;
  private lastIn = 0;
  private finished = false;
  constructor(private holdS: number, private band: number) {}
  push(t: number, cents: number | null): { dir: 'in' | 'sharp' | 'flat' | 'none'; heldS: number; done: boolean } {
    const inBand = cents !== null && Math.abs(cents) <= this.band;
    if (inBand) {
      if (this.start === null) this.start = t;
      this.lastIn = t;
    } else if (this.start !== null && t - this.lastIn > GRACE_S) {
      this.start = null;
    }
    const heldS = this.start === null ? 0 : this.lastIn - this.start;
    if (heldS >= this.holdS - 1e-9) this.finished = true;
    const dir = cents === null ? 'none' : inBand ? 'in' : cents > 0 ? 'sharp' : 'flat';
    return { dir, heldS, done: this.finished };
  }
}
