import type { Mode } from '../song/types';

export type Route =
  | { name: 'list' }
  | { name: 'play'; id: string; mode: Mode }
  | { name: 'record' }
  | { name: 'shared'; data: string };

export function parseRoute(hash: string): Route {
  const h = hash.replace(/^#/, '');
  if (h.startsWith('song=')) return { name: 'shared', data: h.slice(5) };
  if (h === '/record') return { name: 'record' };
  const m = /^\/play\/([^?]+)(?:\?(.*))?$/.exec(h);
  if (m) {
    const params = new URLSearchParams(m[2] ?? '');
    const mode: Mode = params.get('mode') === 'playalong' ? 'playalong' : 'practice';
    return { name: 'play', id: decodeURIComponent(m[1]!), mode };
  }
  return { name: 'list' };
}

export function playHref(id: string, mode: Mode = 'practice'): string {
  return `#/play/${encodeURIComponent(id)}?mode=${mode}`;
}
