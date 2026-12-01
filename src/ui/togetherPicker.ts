import type { Store } from '../storage/store';
import { en } from '../i18n/en';
import { el } from './dom';
import type { Song } from '../song/types';
import type { Level } from '../game/levels';
import { isOn } from '../features';
import { maxPlayers, type Together } from './togetherLayout';
import { openPlayersSheet } from './playersSheet';
import { renderTogetherScreen } from './togetherScreen';

/** Highest Duet part count that meets the spec bar. Task 6 sets it from the gap table. 0 = no Duet. */
export const DUET_MAX_PARTS = 0;

/** The mode lives only for the screen (not persisted, not in the route). A re-render can keep it once. */
let current: Together = 'solo';
let keep = false;
export function keepTogetherOnce(): void { keep = true; }
function begin(): Together {
  if (!keep) current = 'solo';
  keep = false;
  return current;
}

/** Start hands over to the together screen, which cleans itself up when the router replaces it. */
export function startTogether(root: HTMLElement, store: Store, song: Song, together: Exclude<Together, 'solo'>, level: Level, tempo: number): void {
  renderTogetherScreen(root, store, song, together, level, tempo);
}

export type TogetherPicker = { node: HTMLElement; mode(): Together };

export function togetherModes(store: Store): Together[] {
  if (!isOn(store, 'playTogether')) return ['solo'];
  const m: Together[] = ['solo', 'turns', 'team'];
  if (isOn(store, 'duetParts') && DUET_MAX_PARTS >= 2) m.push('duet');
  return m;
}

/**
 * Mode picker for the setup screen: Solo, Take turns, Team (Duet behind its feature) and the players
 * button. Null when `playTogether` is off, so the setup screen is then exactly today's.
 */
export function buildTogetherPicker(store: Store, onMode: (t: Together) => void, onPlayers: () => void): TogetherPicker | null {
  const modes = togetherModes(store);
  if (modes.length === 1) return null;
  let mode = begin();
  if (!modes.includes(mode)) mode = 'solo';
  current = mode;
  const names: Record<Together, string> = { solo: en.togetherSolo, turns: en.togetherTurns, team: en.togetherTeam, duet: en.togetherDuet };
  const btns = modes.map((m) => {
    const b = el('button', { type: 'button', class: 'seg', testid: `together-${m}`, text: names[m] });
    b.addEventListener('click', () => set(m));
    return b;
  });
  const info = el('p', { class: 'mode-info', testid: 'together-info' });
  const playersBtn = el('button', { type: 'button', class: 'btn ghost', testid: 'players-open' });
  playersBtn.addEventListener('click', () => openPlayersSheet(store, maxPlayers(mode, DUET_MAX_PARTS), () => { showCount(); onPlayers(); }));
  const showCount = (): void => { playersBtn.textContent = en.playersOpen(store.getPlayers().length); };
  const grid = modes.length === 3 ? 'segmented three' : 'segmented four';
  const node = el('div', { class: 'together-picker' },
    el('div', { class: grid, role: 'group', 'aria-label': en.together }, ...btns), info, playersBtn);
  function set(m: Together): void {
    mode = current = m;
    modes.forEach((x, i) => btns[i]!.setAttribute('aria-pressed', String(x === m)));
    info.textContent = en.togetherInfo[m] ?? '';
    info.hidden = m === 'solo';
    playersBtn.hidden = m === 'solo';
    showCount();
    onMode(m);
  }
  set(mode);
  return { node, mode: () => mode };
}
