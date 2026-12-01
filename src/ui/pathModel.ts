import type { Persona, Progression } from '../storage/store';
import type { Song } from '../song/types';
import { LIBRARY } from '../library/songs';
import { STATIONS, currentStation, stationOf } from '../progress/stations';
import { airHref, earHref, playHref } from './router';

export type HomeView = 'plain' | 'path' | 'explorer';

/** Which home screen a persona gets. Progression off, or persona 'free', is today's plain song list. */
export const homeView = (progressionOn: boolean, persona: Persona): HomeView =>
  !progressionOn || persona === 'free' ? 'plain' : persona;

/** The welcome appears once from the home route. An automated browser skips it so existing end-to-end specs start on the list. */
export const showWelcome = (progressionOn: boolean, welcomed: boolean, automated: boolean): boolean =>
  progressionOn && !welcomed && !automated;

export type StationRow = { n: number; title: string; stamped: string | null; here: boolean; songs: number };

/** Library songs placed at station n. */
export const stationSongs = (n: number): Song[] => LIBRARY.filter((s) => stationOf(s) === n);

export function stationRows(p: Progression): StationRow[] {
  const cur = currentStation(p);
  return STATIONS.map((s) => ({ n: s.n, title: s.title, stamped: p.stamps[s.n] ?? null, here: s.n === cur, songs: stationSongs(s.n).length }));
}

export type StationView = { n: number; title: string; current: boolean; ahead: boolean; stamped: string | null };

/** Nothing locks: `ahead` only changes a line of text. */
export function stationView(p: Progression, n: number): StationView {
  const cur = currentStation(p);
  return { n, title: STATIONS[n - 1]?.title ?? '', current: n === cur, ahead: n > cur, stamped: p.stamps[n] ?? null };
}

/** Pitches of the needle intermissions (written soprano pitch): D5, low D, G4. */
const AIR_MIDI: Record<number, number> = { 2: 74, 3: 62, 7: 67 };
/** The card drill each other kind opens (cards.ts): tonguing T1, note pair T5, dotted R4, crisp R5. */
const KIND_CARD: Record<string, string> = { tonguing: 'card-T1', transition: 'card-T5', dotted: 'card-R4', crisp: 'card-R5' };

export type Intermission = { kind: string; href: string };

/** The under-a-minute break of station n and where it opens. */
export function intermissionOf(n: number): Intermission {
  const kind = STATIONS[n - 1]?.intermission ?? 'echo';
  if (kind === 'echo') return { kind, href: earHref() };
  if (kind === 'air') return { kind, href: airHref(AIR_MIDI[n] ?? 67) };
  return { kind, href: playHref(KIND_CARD[kind] ?? 'card-T1', 'practice') };
}
