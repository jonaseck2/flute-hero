import type { Level } from '../game/levels';
import type { Grade } from '../game/grading';
import type { InstrumentId } from '../song/instruments';
import { prune } from './prune';

export type Performance = {
  id: string;
  songId: string;
  createdAt: number;
  durationS: number;
  mime: string;
  bytes: number;
  level: Level;
  tempo: number;
  transpose: number;
  /** The recorder the timeline was played on. Absent in records from before v-goals. */
  instrument?: InstrumentId;
  timeline: { t: number; midi: number; grade: Grade | null }[];
};

const DB = 'flute-hero-concerts';

let dbPromise: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('meta', { keyPath: 'id' });
      req.result.createObjectStore('audio');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  dbPromise.catch(() => {
    dbPromise = null;
  });
  return dbPromise;
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function request<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

let persistAsked = false;
/** Asks the browser not to evict the recordings. Once per page load. */
function askPersist(): void {
  if (persistAsked) return;
  persistAsked = true;
  void navigator.storage?.persist?.().catch(() => undefined);
}

/** Saves a recording, then deletes what `prune` names. */
export async function savePerformance(p: Performance, blob: Blob): Promise<void> {
  askPersist();
  const db = await open();
  const tx = db.transaction(['meta', 'audio'], 'readwrite');
  tx.objectStore('meta').put(p);
  tx.objectStore('audio').put(blob, p.id);
  await done(tx);
  // The recording is stored. A failure below must not report the save as failed.
  try {
    const all = await request(db.transaction('meta').objectStore('meta').getAll() as IDBRequest<Performance[]>);
    for (const id of prune(all)) await deletePerformance(id);
  } catch {
    /* pruning retries at the next save */
  }
}

/** Recordings of one song, newest first. */
export async function listPerformances(songId: string): Promise<Performance[]> {
  const db = await open();
  const all = await request(db.transaction('meta').objectStore('meta').getAll() as IDBRequest<Performance[]>);
  return all.filter((p) => p.songId === songId).sort((a, b) => b.createdAt - a.createdAt);
}

export async function getPerformance(id: string): Promise<Performance | null> {
  const db = await open();
  return (await request(db.transaction('meta').objectStore('meta').get(id) as IDBRequest<Performance | undefined>)) ?? null;
}

export async function getAudio(id: string): Promise<Blob | null> {
  const db = await open();
  return (await request(db.transaction('audio').objectStore('audio').get(id) as IDBRequest<Blob | undefined>)) ?? null;
}

export async function deletePerformance(id: string): Promise<void> {
  const db = await open();
  const tx = db.transaction(['meta', 'audio'], 'readwrite');
  tx.objectStore('meta').delete(id);
  tx.objectStore('audio').delete(id);
  await done(tx);
}
