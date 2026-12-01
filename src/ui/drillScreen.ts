import type { Store } from '../storage/store';
import { pickWeakness } from '../game/weakness';
import { makeDrill } from '../game/drills';
import { isOn, currentInstrument } from '../features';
import { en } from '../i18n/en';
import { el, backLink } from './dom';
import { renderPlayScreen } from './playScreen';
import { renderAirNeedle } from './airNeedle';
import { renderPlaceholder } from './songList';
import { playHref } from './router';
import { totalShift } from '../song/transpose';
import { songById } from '../progress/songById';

/**
 * The drill for the weakest spot of a song, from its stored note stats. A song drill runs on the
 * play screen in Practice; the air drill has its own needle screen. Returns cleanup.
 */
export function renderDrillScreen(root: HTMLElement, store: Store, songId: string): () => void {
  const song = songById(store, songId);
  if (!song) {
    renderPlaceholder(root, en.appName, en.songNotFound);
    return () => undefined;
  }
  const w = isOn(store, 'drills') && song.notes.length > 0 ? pickWeakness(store.getRunStats(song.id), { march: isOn(store, 'marchDrills') && !!song.tags?.includes('march'), bpm: song.bpm }) : null;
  if (!w) {
    root.replaceChildren(
      el(
        'section',
        { class: 'placeholder' },
        el('header', { class: 'topbar' }, backLink(), el('h1', { class: 'song-title', text: en.drillHeading })),
        el('p', { class: 'notice', testid: 'drill-none', text: en.drillNone }),
        el('a', { class: 'btn primary', href: playHref(song.id, 'practice'), text: en.drillToSong }),
      ),
    );
    return () => undefined;
  }
  const d = makeDrill(w, song, totalShift(store, song, currentInstrument(store)));
  if (d.song) {
    // The drill song is in the stored key: carry the user's key shift and the instrument fit.
    const shift = totalShift(store, song, currentInstrument(store));
    return renderPlayScreen(root, store, d.song, 'practice', undefined, { kind: d.kind, sourceId: song.id, shift });
  }
  return renderAirNeedle(root, store, song, d);
}
