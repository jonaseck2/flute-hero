import type { Song } from '../song/types';
import type { Store } from '../storage/store';
import { sv } from '../i18n/sv';
import { el, backLink } from './dom';
import { laneHue } from './lanes';
import { playHref } from './router';
import { starRow } from './stars';
import { shareSong } from './shareImport';
import { LIBRARY } from '../library/songs';

/** The notes a song uses, as a row of lane-coloured ticks ordered by pitch. */
export function noteStrip(song: Song): HTMLElement {
  const lanes = [...new Set(song.notes.map((n) => n.midi))].sort((a, b) => a - b);
  const strip = el('span', { class: 'strip', 'aria-hidden': 'true' });
  const lo = lanes[0] ?? 60;
  const hi = lanes[lanes.length - 1] ?? 60;
  for (const m of lanes) {
    const tick = el('i');
    tick.style.background = `hsl(${laneHue(m)}, 80%, 64%)`;
    tick.style.height = `${8 + (hi > lo ? ((m - lo) / (hi - lo)) * 14 : 7)}px`;
    strip.append(tick);
  }
  return strip;
}

function shareBtn(song: Song): HTMLElement {
  const b = el('button', { type: 'button', class: 'share-btn', testid: `share-${song.id}`, 'aria-label': sv.shareLabel(song.title) });
  b.innerHTML =
    '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 13v6h14v-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  b.addEventListener('click', () => void shareSong(song));
  return b;
}

function row(song: Song, store: Store): HTMLElement {
  const bestStars = Math.max(
    store.getProgress(song.id, 'practice')?.best.stars ?? 0,
    store.getProgress(song.id, 'playalong')?.best.stars ?? 0,
  );
  const [num, den] = song.timeSig;
  return el(
    'li',
    { class: 'song-row' },
    el(
      'a',
      { class: 'song', href: playHref(song.id), testid: `song-${song.id}` },
      el(
        'span',
        { class: 'song-main' },
        el('span', { class: 'song-name', text: song.title }),
        el('span', { class: 'song-meta', text: `${num}/${den}   ${sv.notes(song.notes.length)}` }),
      ),
      noteStrip(song),
      bestStars > 0 ? starRow(bestStars, 'stars tiny') : el('span', { class: 'stars-gap' }),
    ),
    shareBtn(song),
  );
}

export function renderSongList(root: HTMLElement, store: Store): void {
  const songs = store.listSongs();
  // "Mina låtar" holds every saved song, including recordings adopted from the library.
  const builtIn = new Set(LIBRARY.map((s) => s.id));
  const mine = songs.filter((s) => !builtIn.has(s.id));
  const lib = songs.filter((s) => builtIn.has(s.id));
  root.replaceChildren(
    el(
      'section',
      { class: 'list' },
      el(
        'header',
        { class: 'list-head' },
        el('h1', { class: 'brand', text: sv.appName }),
        el('a', { class: 'btn primary small', href: '#/record', testid: 'record', text: sv.record }),
      ),
      !store.persistent && el('p', { class: 'notice', role: 'status', text: sv.notPersistent }),
      mine.length > 0 && el('h2', { text: sv.mySongs }),
      mine.length > 0 && el('ul', { class: 'songs' }, ...mine.map((s) => row(s, store))),
      el('h2', { text: sv.library }),
      el('ul', { class: 'songs' }, ...lib.map((s) => row(s, store))),
      el('footer', { class: 'list-foot' }, el('a', { href: 'pitch-test.html', text: sv.micTest })),
    ),
  );
}

export function renderPlaceholder(root: HTMLElement, title: string, text: string): void {
  root.replaceChildren(
    el(
      'section',
      { class: 'placeholder' },
      el('header', { class: 'topbar' }, backLink(), el('h1', { class: 'song-title', text: title })),
      el('p', { class: 'notice', text }),
    ),
  );
}
