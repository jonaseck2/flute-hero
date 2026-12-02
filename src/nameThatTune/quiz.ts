import { easyVersion } from '../game/easyVersion';
import { LEVELS } from '../game/levels';
import { matchScore } from '../match/matcher';
import { barLength } from '../song/constants';
import type { Song } from '../song/types';

export type Version = 'original' | 'easy' | 'heavy';
export const VERSIONS: Version[] = ['original', 'easy', 'heavy'];
export type QuizItem = { songId: string; version: Version; self: number; choices: string[] };
export type Answer = { songId: string; version: Version; self: number; answer: string; correct: boolean; listener: string };

/** Songs that share one tune: never both among one item's choices. */
const TWINS: string[][] = [['british-grenadiers', 'british-grenadiers-song']];
const twinsOf = (id: string): string[] => TWINS.find((g) => g.includes(id))?.filter((x) => x !== id) ?? [];

/** The excerpt length the page plays. */
export const EXCERPT_BARS = 8;

function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(xs: T[], rnd: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** The song as the listener hears it in `version` (full length, at Easy tempo). */
export function versionSong(song: Song, version: Version, library: Song[]): Song {
  if (version === 'original') return song;
  return easyVersion(song, LEVELS.easy.tempo, library, { heavy: version === 'heavy' }).song;
}

/** Notes of the first `EXCERPT_BARS` bars. */
export function excerpt(song: Song): Song {
  const end = song.pickupBeats + EXCERPT_BARS * barLength(song.timeSig);
  return { ...song, notes: song.notes.filter((n) => n.beat < end - 1e-6) };
}

/**
 * `n` items about songs whose Easy version folds something, versions spread evenly (4 each for 12), a song never
 * in the same version twice. Each item has 4 unique choices: the song and 3 others, never two songs of one tune.
 */
export function makeQuiz(library: Song[], seed: number, n = 12): QuizItem[] {
  const rnd = mulberry32(seed);
  const pool = shuffle(library.filter((s) => easyVersion(s, LEVELS.easy.tempo, library).folded > 0), rnd);
  if (pool.length === 0) return [];
  const songs = Array.from({ length: n }, (_, i) => pool[i % pool.length]!);
  const base = Array.from({ length: n }, (_, i) => VERSIONS[i % VERSIONS.length]!);
  let versions = shuffle(base, rnd);
  for (let tries = 0; tries < 500; tries++) {
    const seen = new Set(songs.map((s, i) => `${s.id}:${versions[i]}`));
    if (seen.size === n) break;
    versions = shuffle(base, rnd);
  }
  return songs.map((song, i) => {
    const version = versions[i]!;
    const self = version === 'original' ? 1
      : version === 'easy' ? easyVersion(song, LEVELS.easy.tempo, library).self
      : matchScore(versionSong(song, 'heavy', library).notes, song);
    const banned = new Set([song.id, ...twinsOf(song.id)]);
    const picks: string[] = [];
    for (const d of shuffle(library, rnd)) {
      if (picks.length === 3) break;
      if (banned.has(d.id)) continue;
      picks.push(d.id);
      twinsOf(d.id).forEach((t) => banned.add(t));
      banned.add(d.id);
    }
    return { songId: song.id, version, self, choices: shuffle([song.id, ...picks], rnd) };
  });
}

export type Report = { versions: { version: string; asked: number; correct: number }[]; lowestSelf: number | null };

/**
 * Per version: how many answers and how many correct. `lowestSelf` is the lowest self-score of a (song, version)
 * that more than half of its listeners named correctly ("I don't know" counts as wrong). Null when none.
 */
export function report(results: Answer[]): Report {
  const versions = VERSIONS.map((version) => {
    const rs = results.filter((r) => r.version === version);
    return { version, asked: rs.length, correct: rs.filter((r) => r.correct).length };
  });
  const groups = new Map<string, Answer[]>();
  for (const r of results) groups.set(`${r.songId}:${r.version}`, [...(groups.get(`${r.songId}:${r.version}`) ?? []), r]);
  let lowestSelf: number | null = null;
  for (const g of groups.values()) {
    if (g.filter((r) => r.correct).length * 2 <= g.length) continue;
    const self = g[0]!.self;
    if (lowestSelf === null || self < lowestSelf) lowestSelf = self;
  }
  return { versions, lowestSelf };
}
