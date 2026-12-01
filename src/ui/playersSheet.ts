import type { Store, Player } from '../storage/store';
import { MAX_PLAYERS, PLAYER_HUES } from '../storage/store';
import { en } from '../i18n/en';
import { el } from './dom';
import { isOn } from '../features';
import { INSTRUMENTS, type InstrumentId } from '../song/instruments';

/** `'p-'` plus 6 base-36 characters. A renamed initial keeps its id, so its runs stay. */
export function newPlayerId(rand: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < 6; i++) s += Math.floor(rand() * 36).toString(36);
  return `p-${s}`;
}

/** The first free initial and hue for a new guest. */
export function nextPlayer(list: Player[]): Player {
  const initials = new Set(list.map((p) => p.initial.toUpperCase()));
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const initial = [...letters].find((c) => !initials.has(c)) ?? 'X';
  const used = new Set(list.map((p) => p.hue));
  const hue = PLAYER_HUES.find((h) => !used.has(h)) ?? PLAYER_HUES[list.length % PLAYER_HUES.length]!;
  return { id: newPlayerId(), initial, hue, instrument: 'soprano' };
}

/**
 * Bottom sheet with the player list. Saves on every change and calls `onChange`. Player 1's recorder is
 * `settings.instrument`, so the caller redraws when it changed.
 * `limit` is the player count the chosen mode accepts (at most MAX_PLAYERS entries are stored).
 */
export function openPlayersSheet(store: Store, limit: number, onChange: () => void): void {
  const opener = document.activeElement as HTMLElement | null;
  const cap = Math.min(limit, MAX_PLAYERS);
  const instruments = isOn(store, 'instruments');
  const rows = el('div', { class: 'players-rows' });
  const note = el('p', { class: 'more-note', testid: 'players-limit', hidden: true });
  const addBtn = el('button', { type: 'button', class: 'btn ghost', testid: 'player-add', text: en.playerAdd });

  const save = (list: Player[]): void => {
    const [me, ...guests] = list;
    // Player 1's recorder lives in settings; the store keeps it in step.
    if (me && me.instrument !== store.getSettings().instrument) store.setSettings({ instrument: me.instrument });
    store.setPlayers([me!, ...guests]);
    onChange();
  };

  const draw = (): void => {
    const list = store.getPlayers();
    rows.replaceChildren(
      ...list.map((p, i) => {
        const init = el('input', {
          type: 'text', class: 'player-initial', testid: `player-initial-${i}`, maxlength: 1, value: p.initial, 'aria-label': en.playerInitial(i + 1),
        });
        init.style.borderColor = `hsl(${p.hue}, 75%, 62%)`;
        init.addEventListener('change', () => {
          const v = [...init.value.trim()][0];
          if (!v) { init.value = p.initial; return; }
          save(store.getPlayers().map((q) => (q.id === p.id ? { ...q, initial: v.toUpperCase() } : q)));
          draw();
        });
        const swatch = el('span', { class: 'player-swatch', 'aria-label': en.playerColour(i + 1), role: 'img' });
        swatch.style.background = `hsl(${p.hue}, 75%, 62%)`;
        const seg = instruments && el('div', { class: 'segmented three', role: 'group', 'aria-label': en.instrumentHeading },
          ...(Object.keys(INSTRUMENTS) as InstrumentId[]).map((id) => {
            const b = el('button', { type: 'button', class: 'seg', testid: `player-instrument-${i}-${id}`, 'aria-pressed': String(p.instrument === id), text: en.instrumentNames[id] ?? id });
            b.addEventListener('click', () => {
              save(store.getPlayers().map((q) => (q.id === p.id ? { ...q, instrument: id } : q)));
              draw();
            });
            return b;
          }));
        const rm = i > 0 && el('button', { type: 'button', class: 'btn ghost small', testid: `player-remove-${i}`, 'aria-label': en.playerRemove(i + 1), text: '×' });
        if (rm) rm.addEventListener('click', () => { save(store.getPlayers().filter((q) => q.id !== p.id)); draw(); });
        return el('div', { class: 'player-row', testid: `player-row-${i}` }, init, swatch, seg, rm);
      }),
    );
    const full = list.length >= cap;
    addBtn.disabled = full;
    note.hidden = !full;
    note.textContent = en.togetherLimit(cap);
  };
  addBtn.addEventListener('click', () => {
    const list = store.getPlayers();
    if (list.length >= cap) return;
    save([...list, nextPlayer(list)]);
    draw();
  });

  const close = (): void => {
    backdrop.remove();
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('hashchange', close);
    opener?.focus();
  };
  const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') close(); };
  const closeBtn = el('button', { type: 'button', class: 'btn primary', testid: 'players-close', text: en.close });
  closeBtn.addEventListener('click', close);
  const sheet = el('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': en.players, testid: 'players-sheet' },
    el('h2', { text: en.players }), rows, note, addBtn, closeBtn);
  const backdrop = el('div', { class: 'sheet-backdrop' }, sheet);
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
  document.addEventListener('keydown', onKey);
  window.addEventListener('hashchange', close);
  draw();
  document.body.append(backdrop);
  closeBtn.focus();
}
