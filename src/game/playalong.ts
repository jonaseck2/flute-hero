import type { Song, Result } from '../song/types';
import type { TrackEvent } from '../audio/tracker';
import { Tally, type Judgement } from './score';

const WINDOW_S = 0.25;

export class PlayAlong {
  private factor: number;
  private resolved: boolean[];
  private missed: boolean[];
  private firstTry: boolean[];
  private hitAt: number[];
  constructor(private song: Song, tempoFactor: number) {
    this.factor = Math.min(1.2, Math.max(0.5, tempoFactor));
    const n = song.notes.length;
    this.resolved = new Array(n).fill(false);
    this.missed = new Array(n).fill(false);
    this.firstTry = new Array(n).fill(false);
    this.hitAt = new Array(n).fill(-Infinity);
  }
  noteTime(i: number): number {
    return (this.song.notes[i]!.beat * 60) / (this.song.bpm * this.factor);
  }
  onEvent(e: TrackEvent, songTime: number): Judgement | null {
    if (e.type !== 'onset') return null;
    let hit = -1;
    let near = -1;
    for (let i = 0; i < this.song.notes.length; i++) {
      if (this.resolved[i]) continue;
      const d = Math.abs(songTime - this.noteTime(i));
      if (d > WINDOW_S) continue;
      if (near < 0 || d < Math.abs(songTime - this.noteTime(near))) near = i;
      // Earliest unresolved note of this pitch: a late first note must not take the second one's slot.
      if (hit < 0 && this.song.notes[i]!.midi === e.midi) hit = i;
    }
    if (hit >= 0) {
      const ft = !this.missed[hit];
      this.resolved[hit] = true;
      this.hitAt[hit] = songTime;
      this.firstTry[hit] = ft;
      return { kind: 'hit', index: hit, expected: e.midi, played: e.midi, firstTry: ft };
    }
    // A re-onset of a note hit within the last window is not a wrong note for the pending neighbour.
    const again = this.song.notes.some(
      (n, i) => n.midi === e.midi && songTime - this.hitAt[i]! >= 0 && songTime - this.hitAt[i]! <= WINDOW_S,
    );
    if (again) return null;
    if (near >= 0) {
      this.missed[near] = true;
      return { kind: 'wrong', index: near, expected: this.song.notes[near]!.midi, played: e.midi, firstTry: false };
    }
    return null;
  }
  tick(songTime: number): number[] {
    const out: number[] = [];
    for (let i = 0; i < this.song.notes.length; i++) {
      if (!this.resolved[i] && songTime > this.noteTime(i) + WINDOW_S) {
        this.resolved[i] = true;
        out.push(i);
      }
    }
    return out;
  }
  done(songTime: number): boolean {
    const n = this.song.notes.length;
    return n === 0 || songTime > this.noteTime(n - 1) + WINDOW_S || this.resolved.every(Boolean);
  }
  result(): Result {
    const t = new Tally(this.song.notes.length);
    // Unresolved notes count as not first-try.
    this.firstTry.forEach((ft) => t.record(ft));
    return t.result();
  }
}
