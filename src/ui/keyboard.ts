import { el } from './dom';

const BLACK = new Set([1, 3, 6, 8, 10]);
const isBlack = (m: number): boolean => BLACK.has(m % 12);

export type Keyboard = { node: HTMLElement; show(next: number | null, played?: number | null): void };

/**
 * A piano keyboard from the C at or below `lo` to the B at or above `hi`. `show` lights the next key and marks the one
 * being played. Middle C carries a dot, so a player finds the right octave.
 */
export function keyboard(lo: number, hi: number): Keyboard {
  const from = Math.floor(lo / 12) * 12;
  const to = Math.floor(hi / 12) * 12 + 11;
  const whites = (to - from + 1) / 12 * 7;
  const w = 100 / whites;
  const keys = new Map<number, HTMLElement>();
  const node = el('div', { class: 'keyboard', testid: 'keyboard', 'aria-hidden': 'true' });
  let at = 0;
  for (let m = from; m <= to; m++) {
    const black = isBlack(m);
    const k = el('span', { class: black ? 'key black' : 'key white', 'data-midi': m });
    k.style.left = `${black ? at * w - w * 0.3 : at * w}%`;
    k.style.width = `${black ? w * 0.6 : w}%`;
    if (!black) at++;
    if (m % 12 === 0) k.append(el('span', { class: m === 60 ? 'key-name middle' : 'key-name', text: `C${m / 12 - 1}` }));
    keys.set(m, k);
    node.append(k);
  }
  let shownNext: number | null = null;
  let shownPlayed: number | null = null;
  return {
    node,
    show(next, played = null) {
      if (next === shownNext && played === shownPlayed) return;
      for (const m of [shownNext, shownPlayed]) if (m !== null) keys.get(m)?.classList.remove('next', 'played');
      if (played !== null) keys.get(played)?.classList.add('played');
      if (next !== null) keys.get(next)?.classList.add('next');
      shownNext = next;
      shownPlayed = played;
    },
  };
}
