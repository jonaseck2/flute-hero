import type { Note } from './types';

const SEMI: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const NOTE_RE = /^([A-G])([#b]?)(-?\d+):(\d+(?:\.\d+)?(?:\/\d+)?)$/;
const REST_RE = /^r:(\d+(?:\.\d+)?(?:\/\d+)?)$/;

function beats(s: string): number {
  if (s.includes('/')) {
    const [a, b] = s.split('/');
    return Number(a) / Number(b);
  }
  return Number(s);
}

export function parseMelody(src: string): Note[] {
  const notes: Note[] = [];
  let beat = 0;
  for (const tok of src.split(/[\s|]+/).filter(Boolean)) {
    const rest = REST_RE.exec(tok);
    if (rest) {
      const restLen = rest[1];
      if (restLen === undefined) throw new Error(`bad token: ${tok}`);
      beat += beats(restLen);
      continue;
    }
    const m = NOTE_RE.exec(tok);
    if (!m) throw new Error(`bad token: ${tok}`);
    const [, letter, acc, oct, lenStr] = m;
    if (letter === undefined || acc === undefined || oct === undefined || lenStr === undefined) {
      throw new Error(`bad token: ${tok}`);
    }
    const semi = SEMI[letter];
    if (semi === undefined) throw new Error(`bad token: ${tok}`);
    const len = beats(lenStr);
    if (!(len > 0) || !isFinite(len)) throw new Error(`bad token: ${tok}`);
    const midi = 12 * (Number(oct) + 1) + semi + (acc === '#' ? 1 : acc === 'b' ? -1 : 0);
    notes.push({ midi, beat, beats: len });
    beat += len;
  }
  return notes;
}
