import type { Song } from '../song/types';
import type { Store } from '../storage/store';
import { decodeSong, encodeSong } from '../share/codec';
import { playSong } from '../audio/synth';
import { en } from '../i18n/en';
import { el, backLink, showToast } from './dom';
import { noteStrip } from './songList';
import { foldIntoStoreRange } from '../song/instruments';
import { isValidSong } from '../song/validate';

/** The share icon: an arrow out of a tray. Opens the system share sheet with the song's link. */
export function shareIconButton(song: Song, testid: string): HTMLButtonElement {
  const b = el('button', { type: 'button', class: 'share-btn', testid, 'aria-label': en.shareLabel(song.title) });
  b.innerHTML =
    '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 13v6h14v-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  b.addEventListener('click', () => void shareSong(song));
  return b;
}

export function shareUrl(song: Song): string {
  return location.origin + location.pathname + '#song=' + encodeSong(song);
}

/** Opens the share sheet when the browser has one, otherwise copies the link. */
export async function shareSong(song: Song): Promise<void> {
  // The link carries the stored song, whatever key the sender plays it in. The recipient picks their own key.
  const url = shareUrl(isValidSong(song) ? song : foldIntoStoreRange(song));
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
