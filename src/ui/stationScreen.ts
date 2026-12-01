import type { Song } from '../song/types';
import type { Store } from '../storage/store';
import { STATIONS, reviewSong, stationExercises } from '../progress/stations';
import { en } from '../i18n/en';
import { el, backLink } from './dom';
import { stationView, stationSongs, intermissionOf } from './pathModel';
import { playHref } from './router';
import { starRow } from './stars';
import { localIsoDate } from './playModel';

function songLink(song: Song, store: Store, testid: string): HTMLElement {
  const stars = Math.max(store.getProgress(song.id, 'practice')?.best.stars ?? 0, store.getProgress(song.id, 'playalong')?.best.stars ?? 0);
  return el('a', { class: 'song station-song', href: playHref(song.id), testid },
    el('span', { class: 'song-main' }, el('span', { class: 'song-name', text: song.title })),
    stars > 0 ? starRow(stars, 'stars tiny') : el('span', { class: 'stars-gap' }));
}

/** `#/path/<n>`: the songs of a station, one review song, the exercises and the break. Every link opens. */
export function renderStationScreen(root: HTMLElement, store: Store, n: number): void {
  const v = stationView(store.getProgression(), n);
  const songs = stationSongs(n);
  const review = reviewSong(n, localIsoDate(new Date()));
  const brk = intermissionOf(n);
  const kindText: Record<string, string> = {
    echo: en.stationBreakEcho, air: en.stationBreakAir, tonguing: en.stationBreakTonguing,
    transition: en.stationBreakTransition, dotted: en.stationBreakDotted, crisp: en.stationBreakCrisp,
  };
  root.replaceChildren(
    el('section', { class: 'station-screen' },
      el('header', { class: 'topbar' }, backLink(), el('h1', { class: 'song-title', text: `${en.stationHeading(n)}: ${STATIONS[n - 1]?.title ?? ''}` })),
      el('div', { class: 'station-body' },
        v.ahead && el('p', { class: 'notice', testid: 'station-ahead', text: en.stationAhead }),
        v.stamped && el('p', { class: 'station-stamped', testid: 'station-stamped', text: `${en.pathStampLabel(n)}, ${v.stamped}` }),
        el('h2', { text: en.stationSongsHeading }),
        songs.length > 0
          ? el('ul', { class: 'songs' }, ...songs.map((s) => el('li', { class: 'song-row' }, songLink(s, store, `song-${s.id}`))))
          : el('p', { class: 'place-help', text: en.stationNoSongs }),
        review && el('h2', { text: en.stationReview }),
        review && el('ul', { class: 'songs' }, el('li', { class: 'song-row' }, songLink(review, store, 'station-review'))),
        el('h2', { text: en.stationExercises }),
        el('ul', { class: 'songs' }, ...stationExercises(n).map((s, i) => el('li', { class: 'song-row' }, songLink(s, store, `exercise-${n}-${i + 1}`)))),
        el('h2', { text: en.stationBreak }),
        el('a', { class: 'btn ghost link-btn', href: brk.href, testid: 'station-break', text: kindText[brk.kind] ?? en.stationBreak }))),
  );
}
