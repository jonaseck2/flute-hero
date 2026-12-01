import type { Store } from '../storage/store';
import { backfill } from '../progress/stations';
import { en } from '../i18n/en';
import { el, backLink } from './dom';
import { stationRows } from './pathModel';
import { stationHref } from './router';

/** The 13 station rows. The first call on a device runs the backfill. Rows are links: nothing is locked. */
export function pathBody(store: Store): HTMLElement {
  backfill(store);
  const rows = stationRows(store.getProgression());
  return el('ol', { class: 'stations', testid: 'stations' },
    ...rows.map((r) =>
      el('li', {},
        el('a', { class: r.here ? 'station is-here' : 'station', href: stationHref(r.n), testid: `station-${r.n}`, 'aria-label': en.pathStationLabel(r.n, r.title) },
          el('span', { class: r.stamped ? 'station-n has-stamp' : 'station-n', testid: r.stamped ? `stamp-${r.n}` : undefined, text: String(r.n) }),
          el('span', { class: 'station-main' },
            el('span', { class: 'station-title', text: r.title }),
            el('span', { class: 'station-meta', text: en.pathCount(r.songs) })),
          r.stamped && el('span', { class: 'station-badge', text: en.pathStamped }),
          r.here && el('span', { class: 'station-badge here', testid: 'here', text: en.pathHere })))));
}

/** `#/path`: the station list on its own screen. */
export function renderPathScreen(root: HTMLElement, store: Store): void {
  root.replaceChildren(
    el('section', { class: 'path' }, el('header', { class: 'topbar' }, backLink(), el('h1', { class: 'song-title', text: en.pathTitle })), pathBody(store)),
  );
}
