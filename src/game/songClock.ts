import type { Song } from '../song/types';
import { MATCH_EARLY_BEATS, MATCH_LATE_BEATS, PHASE_GAIN, RATE_GAIN, RATE_MAX, RATE_MIN, SKIP_S, STEP_CAP } from './followConfig';

/**
 * Play-along clock with a variable rate. `songTime(t)` is the time the song would have reached at the run's
 * nominal tempo factor, so PlayAlong, the lanes and the staff read it as they read wall time. `t` is wall
 * seconds since beat 0. The clock matches onsets to the next expected notes itself (it does not rely on
 * PlayAlong's window) and, on a match, moves its rate toward the player's and pulls its phase toward the note.
 */
export class SongClock {
  private r: number;
  private tAnchor = 0;
  private bAnchor = 0;
  private next = 0;
  private lastBeat: number | null = null;
  private notes: Song['notes'];
  private bpm: number;
  private skipS: number;
  constructor(song: Song, private nominal: number, startFactor: number, private follow: boolean) {
    this.notes = song.notes;
    this.bpm = song.bpm;
    this.skipS = Math.max(SKIP_S, (MATCH_LATE_BEATS * 60) / (song.bpm * nominal));
    this.r = follow ? clampRate(startFactor) : startFactor;
  }
  rate(): number { return this.r; }
  beats(t: number): number { return this.bAnchor + ((t - this.tAnchor) * this.bpm * this.r) / 60; }
  songTime(t: number): number { return (this.beats(t) * 60) / (this.bpm * this.nominal); }
  private noteSongTime(i: number): number { return (this.notes[i]!.beat * 60) / (this.bpm * this.nominal); }
  /** The rule: move the rate toward the player's after a judged note. Times are nominal song seconds. */
  onJudged(expectedSongTime: number, playedSongTime: number, beatsSinceLast: number): void {
    if (!this.follow) return;
    const errBeats = ((playedSongTime - expectedSongTime) * this.bpm * this.nominal) / 60;
    const step = Math.min(STEP_CAP, Math.max(-STEP_CAP, -RATE_GAIN * (errBeats / Math.max(0.25, beatsSinceLast))));
    this.r = clampRate(this.r * (1 + step));
  }
  /** Skip notes the clock has passed by more than SKIP_S. Never moves the rate. */
  tick(t: number): void {
    const s = this.songTime(t);
    while (this.next < this.notes.length && s > this.noteSongTime(this.next) + this.skipS) this.next++;
  }
  /** An onset at wall time `t`. A pitch match on the next one or two expected notes re-anchors the clock. */
  onOnset(midi: number, t: number): void {
    if (!this.follow) return;
    this.tick(t);
    const b = this.beats(t);
    for (let k = this.next; k <= this.next + 3 && k < this.notes.length; k++) {
      const n = this.notes[k]!;
      const off = b - n.beat;
      if (n.midi !== midi || off < -MATCH_EARLY_BEATS || off > MATCH_LATE_BEATS) continue;
      // The first matched note has no interval behind it: it sets the phase only.
      if (this.lastBeat !== null) this.onJudged(this.noteSongTime(k), (b * 60) / (this.bpm * this.nominal), n.beat - this.lastBeat);
      this.tAnchor = t;
      this.bAnchor = b - PHASE_GAIN * off;
      this.lastBeat = n.beat;
      this.next = k + 1;
      return;
    }
  }
}

function clampRate(r: number): number { return Math.min(RATE_MAX, Math.max(RATE_MIN, r)); }
