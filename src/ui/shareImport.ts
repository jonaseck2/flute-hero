import type { Song } from '../song/types';
import type { Store } from '../storage/store';
import { decodeSong, encodeSong } from '../share/codec';
import { playSong } from '../audio/synth';
import { en } from '../i18n/en';
import { el, backLink, showToast } from './dom';
import { noteStrip } from './songList';
import { effectiveSong } from '../song/transpose';
import { foldIntoStoreRange } from '../song/instruments';
import { isValidSong } from '../song/validate';

export function shareUrl(song: Song): string {
  return location.origin + location.pathname + '#song=' + encodeSong(song);
}

/** Opens the share sheet when the browser has one, otherwise copies the link. */
export async function shareSong(song: Song, store?: Store): Promise<void> {
  // The link carries the song in the user's key. A key that leaves 60-86 folds back into it (the codec rejects the rest).
  const moved = store ? effectiveSong(store, song) : song;
  const url = shareUrl(isValidSong(moved) ? moved : foldIntoStoreRange(moved));
  try {
    if (typeof navigator.share === 'function') {
      await navigator.share({ title: song.title, url });
      return;
    }
  } catch (err) {
    if (err && typeof err === 'object' && (err as { name?: string }).name === 'AbortError') return;
  }
  try {
    await navigator.clipboard.writeText(url);
    showToast(en.linkCopied);
  } catch {
    showToast(en.linkFailed);
  }
}

/** Decodes a shared song. Returns null on bad input. */
export function decodeShared(data: string): Song | null {
  return decodeSong(data);
}

/** Shows a shared song with a save button. Returns cleanup. */
export function renderShareImport(root: HTMLElement, store: Store, song: Song): () => void {
  let player: { stop(): void } | null = null;
  const listen = el('button', { type: 'button', class: 'btn ghost', testid: 'listen', text: en.listen });
  const save = el('button', { type: 'button', class: 'btn primary', testid: 'import-save', text: en.importSave });
  listen.addEventListener('click', () => {
    player?.stop();
    const p = playSong(song, 1);
    player = p;
  });
  save.addEventListener('click', () => {
    store.saveSong({ ...song, id: crypto.randomUUID(), source: 'recorded', createdAt: Date.now() });
    showToast(en.saved);
    location.hash = '#/';
  });
  const [num, den] = song.timeSig;
  root.replaceChildren(
    el(
      'section',
      { class: 'rec' },
      el('header', { class: 'topbar' }, backLink(), el('h1', { class: 'song-title', text: en.sharedHeading })),
      el(
        'div',
        { class: 'rec-body' },
        el(
          'div',
          { class: 'rec-preview' },
          el('p', { class: 'song-name', testid: 'shared-title', text: song.title }),
          noteStrip(song),
          el('p', { class: 'rec-meta', text: `${num}/${den}   ${en.notes(song.notes.length)}` }),
        ),
        el('div', { class: 'actions' }, listen, save),
      ),
    ),
  );
  return () => player?.stop();
}
