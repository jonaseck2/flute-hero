import type { Mode } from '../song/types';
import { STATION_COUNT } from '../progress/stations';

export type BarRange = { fromBeat: number; toBeat: number };
export type Route =
  | { name: 'list' }
  | { name: 'play'; id: string; mode: Mode; bars?: BarRange }
  | { name: 'record' }
  | { name: 'ear' }
  | { name: 'tuner' }
  | { name: 'placement' }
  | { name: 'explore' }
  | { name: 'welcome' }
  | { name: 'path' }
  | { name: 'station'; n: number }
  | { name: 'air'; midi: number }
  | { name: 'drill'; id: string }
  | { name: 'entry'; id?: string; scan?: true }
  | { name: 'phrases'; id: string }
  | { name: 'concert'; id: string; play?: string }
  | { name: 'shared'; data: string };

function parseBars(v: string | null): BarRange | null {
  const m = /^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/.exec(v ?? '');
  if (!m) return null;
  const fromBeat = Number(m[1]);
  const toBeat = Number(m[2]);
  return toBeat > fromBeat ? { fromBeat, toBeat } : null;
}

export function parseRoute(hash: string): Route {
  const h = hash.replace(/^#/, '');
  if (h.startsWith('song=')) return { name: 'shared', data: h.slice(5) };
  if (h === '/record') return { name: 'record' };
  if (h === '/ear') return { name: 'ear' };
  if (h === '/tuner') return { name: 'tuner' };
  if (h === '/placement') return { name: 'placement' };
  if (h === '/explore') return { name: 'explore' };
  if (h === '/welcome') return { name: 'welcome' };
  if (h === '/path') return { name: 'path' };
  const st = /^\/path\/(\d+)$/.exec(h);
  if (st) {
    const n = Number(st[1]);
    return n >= 1 && n <= STATION_COUNT ? { name: 'station', n } : { name: 'path' };
  }
  const air = /^\/air\/(\d+)$/.exec(h);
  if (air) return { name: 'air', midi: Number(air[1]) };
  if (h === '/entry') return { name: 'entry' };
  if (h === '/scan') return { name: 'entry', scan: true };
  const e = /^\/entry\/([^?]+)$/.exec(h);
  if (e) return { name: 'entry', id: decodeURIComponent(e[1]!) };
  const ph = /^\/phrases\/([^?]+)$/.exec(h);
  if (ph) return { name: 'phrases', id: decodeURIComponent(ph[1]!) };
  const c = /^\/concert\/([^?]+)(?:\?(.*))?$/.exec(h);
  if (c) {
    const play = new URLSearchParams(c[2] ?? '').get('play');
    return play ? { name: 'concert', id: decodeURIComponent(c[1]!), play } : { name: 'concert', id: decodeURIComponent(c[1]!) };
  }
  const d = /^\/drill\/([^?]+)$/.exec(h);
  if (d) return { name: 'drill', id: decodeURIComponent(d[1]!) };
  const m = /^\/play\/([^?]+)(?:\?(.*))?$/.exec(h);
  if (m) {
    const params = new URLSearchParams(m[2] ?? '');
    const id = decodeURIComponent(m[1]!);
    const bars = parseBars(params.get('bars'));
    // A bar loop always runs in Practice.
    if (bars) return { name: 'play', id, mode: 'practice', bars };
    const mode: Mode = params.get('mode') === 'playalong' ? 'playalong' : 'practice';
    return { name: 'play', id, mode };
  }
  return { name: 'list' };
}

export function playHref(id: string, mode: Mode = 'practice'): string {
  return `#/play/${encodeURIComponent(id)}?mode=${mode}`;
}

/** Practice loop over the beat range [fromBeat, toBeat). */
export function loopHref(id: string, fromBeat: number, toBeat: number): string {
  return `${playHref(id, 'practice')}&bars=${fromBeat}-${toBeat}`;
}

/** The drill for the weakest spot of a song. */
export function drillHref(id: string): string {
  return `#/drill/${encodeURIComponent(id)}`;
}

/** The note-entry editor: a new song, or an edit of the private song `id`. */
export function entryHref(id?: string): string {
  return id === undefined ? '#/entry' : `#/entry/${encodeURIComponent(id)}`;
}

/** The phrase practice list of a song. */
export function phrasesHref(id: string): string {
  return `#/phrases/${encodeURIComponent(id)}`;
}

/** The concert screen of a song, or the playback of one of its recordings. */
export function concertHref(id: string, play?: string): string {
  const base = `#/concert/${encodeURIComponent(id)}`;
  return play ? `${base}?play=${encodeURIComponent(play)}` : base;
}

/** Ear mode: echo items. */
export const earHref = (): string => '#/ear';

/** The tuner screen. */
export const tunerHref = (): string => '#/tuner';

/** Explorer placement check. */
export const placementHref = (): string => '#/placement';

/** Explorer challenge cards. */
export const exploreHref = (): string => '#/explore';

/** First-launch choice of home screen. */
export const welcomeHref = (): string => '#/welcome';

/** The Path station list. */
export const pathHref = (): string => '#/path';

/** One station of the Path. */
export const stationHref = (n: number): string => `#/path/${n}`;

/** A long-tone needle drill on one note. */
export const airHref = (midi: number): string => `#/air/${midi}`;
