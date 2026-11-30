import './ui/style.css';
import { createStore } from './storage/store';
import { parseRoute } from './ui/router';
import { renderSongList, renderPlaceholder } from './ui/songList';
import { renderPlayScreen } from './ui/playScreen';
import { sv } from './i18n/sv';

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
const root = document.getElementById('app')!;
let cleanup: (() => void) | null = null;

function render(): void {
  cleanup?.();
  cleanup = null;
  const r = parseRoute(location.hash);
  switch (r.name) {
    case 'play': {
      const song = store.listSongs().find((s) => s.id === r.id);
      if (!song) renderPlaceholder(root, sv.appName, sv.songNotFound);
      else cleanup = renderPlayScreen(root, store, song, r.mode);
      break;
    }
    case 'record': // Task 11
      renderPlaceholder(root, sv.record, sv.comingSoon);
      break;
    case 'shared': // Task 11
      renderPlaceholder(root, sv.appName, sv.comingSoon);
      break;
    default:
      renderSongList(root, store);
  }
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', render);
render();
