import { SONG_ORIGINS, type Song } from './types';

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** True when `s` is a song the game can play: shared by the share codec and the store. */
export function isValidSong(s: unknown): s is Song {
  if (!s || typeof s !== 'object') return false;
  const o = s as Record<string, unknown>;
  if (typeof o.id !== 'string' || typeof o.title !== 'string') return false;
  if (!isNum(o.bpm) || o.bpm < 20 || o.bpm > 300) return false;
  if (!isNum(o.keySig) || !Number.isInteger(o.keySig) || o.keySig < -7 || o.keySig > 7) return false;
  if (!isNum(o.pickupBeats) || o.pickupBeats < 0) return false;
  if (!isNum(o.createdAt)) return false;
  if (o.source !== 'recorded' && o.source !== 'library') return false;
  if (o.origin !== undefined && !SONG_ORIGINS.includes(o.origin as never)) return false;
  if (o.tags !== undefined && (!Array.isArray(o.tags) || !o.tags.every((t) => typeof t === 'string'))) return false;
  const ts = o.timeSig;
  if (!Array.isArray(ts) || ts.length !== 2 || ![2, 3, 4, 6].includes(ts[0]) || ![4, 8].includes(ts[1])) return false;
  const notes = o.notes;
  if (!Array.isArray(notes) || notes.length < 1) return false;
  let prev = 0;
  for (const n of notes) {
    if (!n || typeof n !== 'object') return false;
    const { midi, beat, beats, slur } = n as Record<string, unknown>;
    if (slur !== undefined && typeof slur !== 'boolean') return false;
    if (!isNum(midi) || !Number.isInteger(midi) || midi < 60 || midi > 86) return false;
    if (!isNum(beats) || beats <= 0) return false;
    if (!isNum(beat) || beat < 0 || beat < prev) return false;
    prev = beat;
  }
  return true;
}
