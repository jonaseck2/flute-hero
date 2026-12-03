import type { Song } from '../song/types';
import type { Level } from '../game/levels';
import type { BarRange } from './router';
import { hint } from '../game/feedback';
import { en } from '../i18n/en';

/** The notes in [fromBeat, toBeat), moved earlier by whole bars so the loop starts near beat 0. */
export function loopSong(song: Song, bars: BarRange): Song | null {
  const eps = 1e-9;
  const kept = song.notes.filter((n) => n.beat >= bars.fromBeat - eps && n.beat < bars.toBeat - eps);
  if (kept.length === 0) return null;
  const q = (song.timeSig[0] * 4) / song.timeSig[1];
  const shift = Math.max(0, Math.floor((bars.fromBeat - song.pickupBeats) / q + eps) * q);
  return { ...song, notes: kept.map((n) => ({ ...n, beat: n.beat - shift })) };
}

/** Counts loop passes. Done after two clean passes in a row. */
export class LoopCounter {
  private clean = 0;
  reset(): void { this.clean = 0; }
  pass(allFirstTry: boolean): 'again' | 'done' {
    this.clean = allFirstTry ? this.clean + 1 : 0;
    return this.clean >= 2 ? 'done' : 'again';
  }
}

export type BlockStyle = 'solid' | 'dim' | 'outline' | 'none';
export type LevelLook = { staff: number; blocks: BlockStyle };

const STAFF: Record<Level, number> = { easy: 0.3, medium: 0.7, hard: 1 };
const BLOCKS: Record<Level, BlockStyle> = { easy: 'solid', medium: 'dim', hard: 'outline' };

/** Staff opacity (0 = not shown) and block style. On Hard the staff stays and the toggle hides the blocks. */
export function levelLook(level: Level, toggleOn: boolean, staffFeature = true): LevelLook {
  if (!staffFeature) return { staff: 0, blocks: level === 'medium' ? 'dim' : 'solid' };
  if (level === 'hard') return { staff: 1, blocks: toggleOn ? 'outline' : 'none' };
  return { staff: toggleOn ? STAFF[level] : 0, blocks: BLOCKS[level] };
}

/** Whether Listen was pressed on this song screen. Each screen owns one, so closing the screen resets it. */
export class ListenFlag {
  private pressed = false;
  get value(): boolean { return this.pressed; }
  press(): void { this.pressed = true; }
  reset(): void { this.pressed = false; }
}

export function localIsoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** What Practice shows for a note that did not resolve. A Close neighbour gets the label and the direction, a wrong note only the hint. */
export function practiceFeedback(kind: 'close' | 'wrong', expected: number, played: number): { label: string | null; hint: string } {
  const h = hint(expected, played);
  if (kind === 'close') {
    return { label: en.grades.close, hint: h === 'lower' ? en.hintCloseLower : en.hintCloseHigher };
  }
  return { label: null, hint: h === 'squeak' ? en.hintSqueak : h === 'higher' ? en.hintHigher : h === 'lower' ? en.hintLower : '' };
}

/** Practice seconds while a run listens. One take never exceeds `cap`, so a hidden tab cannot add an hour. */
export class PracticeClock {
  private since: number | null = null;
  constructor(private readonly cap: number) {}
  get running(): boolean { return this.since !== null; }
  elapsed(t: number): number { return this.since === null ? 0 : t - this.since; }
  start(t: number): void { this.since = t; }
  /** Seconds since the last start or take. `keepRunning` false pauses the clock. */
  take(t: number, keepRunning: boolean): number {
    if (this.since === null) return 0;
    const s = Math.min(Math.max(0, t - this.since), this.cap);
    this.since = keepRunning ? t : null;
    return s;
  }
}

/** Seconds on one expected note before Practice says it is waiting. */
export const WAIT_HINT_S = 2;
/** Seconds without any sound above the gate before Practice asks about the microphone. */
export const SILENT_HINT_S = 4;

export type LegendLook = 'off' | 'dim' | 'lit';

/**
 * How the fingering chart shows. Practice lights it up after WAIT_HINT_S on one note, on every level:
 * the player is stuck, so the grip is the help. Otherwise the level (Easy) or a long press on Next shows it dimmed.
 */
export function legendLook(o: { legend: boolean; waitGrip: boolean; practice: boolean; waitedS: number; levelLegend: boolean; pressed: boolean }): LegendLook {
  if (!o.legend) return 'off';
  if (o.waitGrip && o.practice && o.waitedS >= WAIT_HINT_S) return 'lit';
  return o.levelLegend || o.pressed ? 'dim' : 'off';
}

/** The calm line under "Next": null while the player is on time. Silence outranks waiting. */
export function waitHint(sinceCurrentS: number, silentS: number, noteName: string): string | null {
  if (silentS >= SILENT_HINT_S) return en.cantHear;
  if (sinceCurrentS >= WAIT_HINT_S) return en.waitingFor(noteName);
  return null;
}
