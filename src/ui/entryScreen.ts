import type { Song, TimeSig } from '../song/types';
import type { Store } from '../storage/store';
import { SIGS, BPM_MIN, BPM_MAX } from '../song/constants';
import { initialState, reduce, toSong, ENTRY_LENGTHS, ENTRY_LOW, ENTRY_HIGH, type EditorAction, type EditorState } from '../entry/editorModel';
import { deriveKeySig } from '../song/keySig';
import { hintName } from '../song/noteNames';
import { playSong } from '../audio/synth';
import { en } from '../i18n/en';
import { el, backLink, showToast } from './dom';
import { laneHue } from './lanes';
import { StaffView } from './staff';
import { openImportSheet } from './importSheet';
import { isOn } from '../features';

const LEN_TEXT: Record<string, string> = { 4: '1', 2: '½', 1: '¼', 0.5: '⅛', 0.25: '1/16' };
const lenId = (b: number): string => (Math.abs(b - 1 / 3) < 1e-9 ? '1/3' : String(b));

/** Note-entry editor: a new song, or `edit` (a private song) with its id kept. Returns cleanup. */
export function renderEntryScreen(root: HTMLElement, store: Store, edit?: Song, scanFirst = false): () => void {
  let state: EditorState = initialState(edit?.notes ?? []);
  let player: { stop(): void } | null = null;
  const id = edit?.id ?? crypto.randomUUID();
  // Origin and key of an imported song survive corrections in the editor.
  let imported: Pick<Song, 'origin' | 'keySig'> | null =
    edit?.origin === 'midi' || edit?.origin === 'musicxml' || edit?.origin === 'scan' ? { origin: edit.origin, keySig: edit.keySig } : null;

  const title = el('input', { type: 'text', id: 'entry-title', testid: 'entry-title', value: edit?.title ?? en.untitled, maxlength: 60 });
  const bpm = el('input', { type: 'number', id: 'entry-bpm', testid: 'entry-bpm', min: BPM_MIN, max: BPM_MAX, step: 1, value: Math.round(edit?.bpm ?? 100), inputmode: 'numeric' });
  const sigIndex = Math.max(0, SIGS.findIndex(([a, b]) => edit && edit.timeSig[0] === a && edit.timeSig[1] === b));
  const sig = el('select', { id: 'entry-sig', testid: 'entry-timesig' },
    ...SIGS.map(([a, b], i) => el('option', { value: i, selected: i === (edit ? sigIndex : 2), text: `${a}/${b}` })));
  const pickup = el('input', { type: 'number', id: 'entry-pickup', testid: 'entry-pickup', min: 0, max: 6, step: 0.5, value: edit?.pickupBeats ?? 0, inputmode: 'decimal' });

  const canvas = el('canvas', { class: 'staff', 'aria-hidden': 'true' });
  const staff = new StaffView(canvas);
  const meta = el('p', { class: 'rec-meta', testid: 'entry-count', role: 'status' });

  const lenBtns = ENTRY_LENGTHS.map((b) => {
    const triplet = lenId(b) === '1/3';
    const btn = el('button', {
      type: 'button', class: 'len-btn', testid: `entry-len-${lenId(b)}`,
      'aria-label': triplet ? en.entryTriplet : en.entryLengthNames[b], text: triplet ? '⅛³' : LEN_TEXT[b],
    });
    btn.addEventListener('click', () => apply({ t: 'length', beats: b }));
    return { b, btn };
  });
  const tool = (testid: string, text: string, a: EditorAction): HTMLButtonElement => {
    const btn = el('button', { type: 'button', class: 'len-btn', testid, text });
    btn.addEventListener('click', () => apply(a));
    return btn;
  };
  const dot = tool('entry-dot', en.entryDot, { t: 'dot' });
  const tie = tool('entry-tie', en.entryTie, { t: 'tie' });
  const rest = tool('entry-rest', en.entryRest, { t: 'rest' });
  const undo = tool('entry-undo', en.entryUndo, { t: 'undo' });
  const del = tool('entry-delete', en.entryDelete, { t: 'delete' });

  const keys: HTMLButtonElement[] = [];
  for (let m = ENTRY_LOW; m <= ENTRY_HIGH; m++) {
    const k = el('button', { type: 'button', class: 'entry-key', testid: `entry-key-${m}` });
    k.style.setProperty('--hue', String(laneHue(m)));
    k.addEventListener('click', () => apply({ t: 'note', midi: m }));
    keys.push(k);
  }

  const listen = el('button', { type: 'button', class: 'btn ghost', testid: 'entry-listen', text: en.listen });
  const save = el('button', { type: 'button', class: 'btn primary', testid: 'entry-save', text: en.save });

  function current(): Song {
    const [num, den] = SIGS[Number(sig.value)] ?? [4, 4];
    const b = Number(bpm.value);
    const p = Number(pickup.value);
    const song = toSong(state, {
      id,
      origin: edit?.origin === 'mic' ? 'mic' : undefined,
      title: title.value.trim() || en.untitled,
      bpm: Number.isFinite(b) ? Math.min(BPM_MAX, Math.max(BPM_MIN, b)) : 100,
      timeSig: [num, den] as TimeSig,
      pickupBeats: Number.isFinite(p) && p >= 0 ? Math.round(p * 12) / 12 : 0,
    });
    const kept = imported ? { ...song, ...imported } : song;
    return edit ? { ...kept, createdAt: edit.createdAt } : kept;
  }

  function draw(): void {
    const keySig = deriveKeySig(state.notes);
    keys.forEach((k, i) => {
      const m = ENTRY_LOW + i;
      k.textContent = `${hintName(m, keySig)}${Math.floor(m / 12) - 1}`;
    });
    for (const { b, btn } of lenBtns) btn.setAttribute('aria-pressed', String(b === state.length));
    dot.setAttribute('aria-pressed', String(state.dotted));
    dot.disabled = state.length === 0.25;
    undo.disabled = state.history.length === 0;
    const empty = state.notes.length === 0;
    del.disabled = empty && state.cursorBeat === 0;
    listen.disabled = empty;
    save.disabled = empty;
    meta.textContent = empty ? en.entryEmpty : en.notes(state.notes.length);
    staff.draw(current(), Math.max(0, state.cursorBeat - 3.5), -1, 1, 0);
  }

  function apply(a: EditorAction): void {
    state = reduce(state, a);
    draw();
  }

  listen.addEventListener('click', () => {
    player?.stop();
    player = playSong(current(), 1);
  });
  save.addEventListener('click', () => {
    if (state.notes.length === 0) return;
    if (!store.saveSong(current())) return void showToast(en.saveFailed);
    player?.stop();
    showToast(en.saved);
    location.hash = '#/';
  });
  sig.addEventListener('change', draw);

  const importBtn = el('button', { type: 'button', class: 'btn ghost small', testid: 'entry-import', text: en.importButton });
  const openSheet = (scanOnly: boolean): void => openImportSheet({ scan: isOn(store, 'sheetScan'), scanOnly }, (song) => {
    player?.stop();
    state = initialState(song.notes);
    imported = { origin: song.origin, keySig: song.keySig };
    title.value = song.title;
    bpm.value = String(Math.min(BPM_MAX, Math.max(BPM_MIN, Math.round(song.bpm))));
    sig.value = String(Math.max(0, SIGS.findIndex(([a, b]) => song.timeSig[0] === a && song.timeSig[1] === b)));
    pickup.value = String(song.pickupBeats);
    draw();
  });
  importBtn.addEventListener('click', () => openSheet(false));

  root.replaceChildren(
    el(
      'section',
      { class: 'rec entry' },
      el('header', { class: 'topbar' }, backLink(), el('h1', { class: 'song-title', text: edit ? en.entryEditTitle : en.entryTitle }), importBtn),
      el(
        'div',
        { class: 'rec-body' },
        el('div', { class: 'rec-preview entry-preview' }, el('div', { class: 'entry-staff' }, canvas), meta),
        el('div', { class: 'entry-row', role: 'group', 'aria-label': en.entryLengths }, ...lenBtns.map((l) => l.btn), dot, tie, rest),
        el('div', { class: 'entry-keys', role: 'group', 'aria-label': en.entryKeys }, ...keys),
        el('div', { class: 'entry-row' }, undo, del),
        el('label', { for: 'entry-title' }, el('span', { text: en.songTitle }), title),
        el('div', { class: 'entry-meta' },
          el('label', { for: 'entry-bpm' }, el('span', { text: en.entryBpm }), bpm),
          el('label', { for: 'entry-sig' }, el('span', { text: en.timeSig }), sig),
          el('label', { for: 'entry-pickup' }, el('span', { text: en.entryPickup }), pickup)),
        el('div', { class: 'actions' }, listen, save),
      ),
    ),
  );
  const ro = new ResizeObserver(() => draw());
  ro.observe(canvas);
  draw();
  if (scanFirst) openSheet(true);
  return () => {
    ro.disconnect();
    player?.stop();
  };
}
