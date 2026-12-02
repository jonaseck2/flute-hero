import './ui/style.css';
import { createStore } from './storage/store';
import { parseRoute } from './ui/router';
import { renderSongList, renderPlaceholder } from './ui/songList';
import { renderPlayScreen } from './ui/playScreen';
import { songById } from './progress/songById';
import { en } from './i18n/en';
import { renderRecordScreen } from './ui/recordScreen';
import { renderDrillScreen } from './ui/drillScreen';
import { renderPhraseScreen } from './ui/phraseScreen';
import { renderEntryScreen } from './ui/entryScreen';
import { renderEarScreen } from './ui/earScreen';
import { renderTunerScreen, tunerRouteOn } from './ui/tunerScreen';
import { renderPlacementScreen } from './ui/placementScreen';
import { renderExploreScreen } from './ui/exploreScreen';
import { renderPathScreen } from './ui/pathScreen';
import { renderStationScreen } from './ui/stationScreen';
import { renderWelcome } from './ui/welcome';
import { renderAirNeedle } from './ui/airNeedle';
import { showWelcome } from './ui/pathModel';
import { makeDrill } from './game/drills';
import { stationExercises } from './progress/stations';
import { renderConcertScreen } from './ui/concertScreen';
import { LIBRARY } from './library/songs';
import { renderShareImport, decodeShared } from './ui/shareImport';
import { showToast } from './ui/dom';
import { isOn } from './features';
import { applyTheme } from './ui/settingsSheet';
import { registerSw } from './pwa';

function safeStorage(): Storage | null {
  try {
    const s = window.localStorage;
    s.setItem('flute-hero.probe', '1');
    s.removeItem('flute-hero.probe');
    return s;
  } catch {
    return null;
  }
}

const store = createStore(safeStorage());
applyTheme(isOn(store, 'themes') ? store.getSettings().theme : 'default');
const root = document.getElementById('app')!;
let cleanup: (() => void) | null = null;

/** Leaves `#/welcome` for the home route and renders it. */
function leaveWelcome(): void {
  history.replaceState(null, '', location.pathname + location.search);
  render();
}

function render(): void {
  cleanup?.();
  cleanup = null;
  const r = parseRoute(location.hash);
  // First launch: the welcome comes before the home screen, once.
  if (r.name === 'list' && showWelcome(isOn(store, 'progression'), store.getProgression().welcomed)) {
    renderWelcome(root, store, leaveWelcome);
    return;
  }
  switch (r.name) {
    case 'play': {
      const song = songById(store, r.id);
      if (!song) renderPlaceholder(root, en.appName, en.songNotFound);
      else cleanup = renderPlayScreen(root, store, song, r.mode, r.bars);
      break;
    }
    case 'drill':
      cleanup = renderDrillScreen(root, store, r.id);
      break;
    case 'phrases':
      // A switched-off feature renders nothing: the route falls back to the list.
      if (!isOn(store, 'phrases')) renderSongList(root, store);
      else cleanup = renderPhraseScreen(root, store, r.id);
      break;
    case 'concert': {
      // A switched-off feature renders nothing: the route falls back to the list.
      if (!isOn(store, 'concert')) {
        renderSongList(root, store);
        break;
      }
      const song = songById(store, r.id);
      if (!song) renderPlaceholder(root, en.appName, en.songNotFound);
      else cleanup = renderConcertScreen(root, store, song, r.play);
      break;
    }
    case 'entry': {
      // A switched-off feature renders nothing: the route falls back to the list.
      if (!isOn(store, 'songEntry')) {
        renderSongList(root, store);
        break;
      }
      if (r.id === undefined) {
        // #/scan: the editor opens with the scan-only sheet (home Scan button).
        cleanup = renderEntryScreen(root, store, undefined, r.scan === true && isOn(store, 'sheetScan'));
        break;
      }
      // Only a private song can be edited; library songs stay as they are.
      const song = LIBRARY.some((s) => s.id === r.id) ? undefined : store.listSongs().find((s) => s.id === r.id);
      if (!song) renderPlaceholder(root, en.appName, en.songNotFound);
      else cleanup = renderEntryScreen(root, store, song);
      break;
    }
    case 'ear':
      // A switched-off feature renders nothing: the route falls back to the list.
      if (!isOn(store, 'progression')) renderSongList(root, store);
      else cleanup = renderEarScreen(root, store);
      break;
    case 'tuner':
      // A switched-off feature renders nothing: the route falls back to the list.
      if (!tunerRouteOn(isOn(store, 'tuner'))) renderSongList(root, store);
      else cleanup = renderTunerScreen(root, store);
      break;
    case 'placement':
      // A switched-off feature renders nothing: the route falls back to the list.
      if (!isOn(store, 'progression')) renderSongList(root, store);
      else cleanup = renderPlacementScreen(root, store);
      break;
    case 'explore':
      if (!isOn(store, 'progression')) renderSongList(root, store);
      else cleanup = renderExploreScreen(root, store);
      break;
    case 'welcome':
      // A switched-off feature renders nothing: the route falls back to the list.
      if (!isOn(store, 'progression')) renderSongList(root, store);
      else renderWelcome(root, store, leaveWelcome);
      break;
    case 'path':
      if (!isOn(store, 'progression')) renderSongList(root, store);
      else renderPathScreen(root, store);
      break;
    case 'station':
      if (!isOn(store, 'progression')) renderSongList(root, store);
      else renderStationScreen(root, store, r.n);
      break;
    case 'air': {
      if (!isOn(store, 'progression')) {
        renderSongList(root, store);
        break;
      }
      const src = stationExercises(1)[0]!;
      cleanup = renderAirNeedle(root, store, src, makeDrill({ kind: 'air', midi: r.midi }, src));
      break;
    }
    case 'record':
      cleanup = renderRecordScreen(root, store);
      break;
    case 'shared': {
      const song = decodeShared(r.data);
      if (!song) {
        history.replaceState(null, '', location.pathname + location.search);
        renderSongList(root, store);
        showToast(en.linkFailed);
      } else cleanup = renderShareImport(root, store, song);
      break;
    }
    default:
      renderSongList(root, store);
  }
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', render);
render();
registerSw(store);
