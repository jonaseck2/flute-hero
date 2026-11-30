import type { Song, Result } from '../song/types';
import type { TrackEvent } from '../audio/tracker';
import { Tally, type Judgement } from './score';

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
  onEvent(e: TrackEvent): Judgement | null {
    if (e.type !== 'onset' || this.done) return null;
    const expected = this.song.notes[this.index]!.midi;
    if (e.midi === expected) {
      const firstTry = !this.missed;
      const j: Judgement = { kind: 'hit', index: this.index, expected, played: e.midi, firstTry };
      this.tally.record(firstTry);
      this.index++;
      this.missed = false;
      return j;
    }
    this.missed = true;
    return { kind: 'wrong', index: this.index, expected, played: e.midi, firstTry: false };
  }
  result(): Result {
    return this.tally.result();
  }
}
