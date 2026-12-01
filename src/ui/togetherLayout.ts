/** Pure layout and limits for the play-together screens. */

export type Together = 'solo' | 'turns' | 'team' | 'duet';

/** Players a mode accepts. Team has no limit (more people can join without an entry). */
export function maxPlayers(t: Together, duetMax: number): number {
  if (t === 'turns') return 6;
  if (t === 'team') return Infinity;
  if (t === 'duet') return duetMax;
  return 1;
}

/** Narrowest column that stays readable (px). */
export const MIN_COLUMN_PX = 90;
const SIDE_PAD = 32;

/** Side-by-side columns while each is at least 90 px, else one column with a badge strip. */
export function columnLayout(players: number, widthPx: number): { kind: 'columns'; width: number } | { kind: 'badges' } {
  const width = (widthPx - SIDE_PAD) / Math.max(1, players);
  return width >= MIN_COLUMN_PX ? { kind: 'columns', width } : { kind: 'badges' };
}
