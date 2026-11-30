import type { Song, Mode, Result } from '../song/types';
import { LIBRARY } from '../library/songs';
import { isValidSong } from '../song/validate';

export type ProgressEntry = { best: Result; last: Result; plays: number };
export interface Store {
  persistent: boolean;
  listSongs(): Song[];
  saveSong(s: Song): void;
  deleteSong(id: string): void;
  getProgress(songId: string, mode: Mode): ProgressEntry | undefined;
  recordResult(songId: string, mode: Mode, r: Result): { improvedBy: number };
}

const KEY = 'flute-hero.v1';
const isResult = (r: unknown): boolean => {
  if (!r || typeof r !== 'object') return false;
  const o = r as Record<string, unknown>;
  return [o.stars, o.firstTry, o.total, o.streak].every((v) => typeof v === 'number' && Number.isFinite(v));
};
const isProgress = (p: unknown): p is ProgressEntry => {
  if (!p || typeof p !== 'object') return false;
  const o = p as Record<string, unknown>;
  return isResult(o.best) && isResult(o.last) && typeof o.plays === 'number' && Number.isFinite(o.plays);
};

type Data = { songs: Song[]; progress: Record<string, ProgressEntry> };

function load(storage: Storage | null): Data {
  const empty: Data = { songs: [], progress: {} };
  if (!storage) return empty;
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return empty;
    const d = JSON.parse(raw) as Partial<Data> | null;
    if (!d || typeof d !== 'object') return empty;
    const progress: Record<string, ProgressEntry> = {};
    if (d.progress && typeof d.progress === 'object' && !Array.isArray(d.progress)) {
      for (const [k, v] of Object.entries(d.progress)) if (isProgress(v)) progress[k] = v;
    }
    return { songs: Array.isArray(d.songs) ? d.songs.filter(isValidSong) : [], progress };
  } catch {
    return empty;
  }
}

export function createStore(storage: Storage | null): Store {
  const data = load(storage);
  const store: Store = {
    persistent: storage !== null,
    listSongs: () => [...LIBRARY, ...[...data.songs].sort((a, b) => b.createdAt - a.createdAt)],
    saveSong(s) {
      data.songs = [...data.songs.filter((x) => x.id !== s.id), s];
      flush();
    },
    deleteSong(id) {
      data.songs = data.songs.filter((x) => x.id !== id);
      flush();
    },
    getProgress: (songId, mode) => data.progress[`${songId}:${mode}`],
    recordResult(songId, mode, r) {
      const k = `${songId}:${mode}`;
      const old = data.progress[k];
      const improvedBy = old ? Math.max(0, r.firstTry - old.last.firstTry) : 0;
      data.progress[k] = {
        best: old && old.best.firstTry >= r.firstTry ? old.best : r,
        last: r,
        plays: (old?.plays ?? 0) + 1,
      };
      flush();
      return { improvedBy };
    },
  };
  function flush(): void {
    if (!storage) return;
    try {
      storage.setItem(KEY, JSON.stringify(data));
    } catch {
      store.persistent = false;
    }
  }
  return store;
}
