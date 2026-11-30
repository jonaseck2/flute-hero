import type { Song, Result } from '../song/types';
import type { TrackEvent } from '../audio/tracker';
import { Tally } from './score';
import type { GradedJudgement } from './grading';

/** Pitch distance in semitones that still shows "Close". */
const CLOSE_SEMITONES = 2;

export class Practice {
  index = 0;
  private missed = false;
  private tally: Tally;
  constructor(private song: Song) {
    this.tally = new Tally(song.notes.length);
  }
  get done(): boolean {
    return this.index >= this.song.notes.length;
  }
  onEvent(e: TrackEvent): GradedJudgement | null {
    if (e.type !== 'onset' || this.done) return null;
    const expected = this.song.notes[this.index]!.midi;
    const distance = Math.abs(e.midi - expected);
    if (distance === 0) {
      const firstTry = !this.missed;
      const grade = firstTry ? 'perfect' : 'good';
      this.tally.record(firstTry);
      const j: GradedJudgement = {
        kind: 'hit', index: this.index, expected, played: e.midi, firstTry, grade, points: 0, multiplier: 1,
      };
      this.index++;
      this.missed = false;
      return j;
    }
    this.missed = true;
    if (distance <= CLOSE_SEMITONES) {
      return { kind: 'close', index: this.index, expected, played: e.midi, firstTry: false, grade: 'close', points: 0, multiplier: 1 };
    }
    return { kind: 'wrong', index: this.index, expected, played: e.midi, firstTry: false, grade: null, points: 0, multiplier: 1 };
  }
  result(): Result {
    return this.tally.result();
  }
}
