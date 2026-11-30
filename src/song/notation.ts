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
      beat += beats(rest[1]);
      continue;
    }
    const m = NOTE_RE.exec(tok);
    if (!m) throw new Error(`bad token: ${tok}`);
    const len = beats(m[4]);
    if (!(len > 0) || !isFinite(len)) throw new Error(`bad token: ${tok}`);
    const midi = 12 * (Number(m[3]) + 1) + SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
    notes.push({ midi, beat, beats: len });
    beat += len;
  }
  return notes;
}
