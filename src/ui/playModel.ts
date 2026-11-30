import type { Song } from '../song/types';
import type { Level } from '../game/levels';
import type { BarRange } from './router';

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
export function levelLook(level: Level, toggleOn: boolean): LevelLook {
  if (level === 'hard') return { staff: 1, blocks: toggleOn ? 'outline' : 'none' };
  return { staff: toggleOn ? STAFF[level] : 0, blocks: BLOCKS[level] };
}

export function localIsoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
