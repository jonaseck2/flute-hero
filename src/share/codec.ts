import type { Song, Note, TimeSig } from '../song/types';
import { isValidSong } from '../song/validate';

const VERSION = 1;
const LATTICE = 12;

function pushVar(out: number[], n: number): void {
  let v = Math.max(0, Math.round(n));
  while (v >= 0x80) {
    out.push((v & 0x7f) | 0x80);
    v = Math.floor(v / 128);
  }
  out.push(v);
}

export function encodeSong(song: Song): string {
  const out: number[] = [VERSION];
  const title = Array.from(new TextEncoder().encode(song.title));
  pushVar(out, title.length);
  out.push(...title);
  const bpm = Math.min(0xffff, Math.round(song.bpm * 10));
  out.push(bpm >> 8, bpm & 0xff);
  out.push(song.timeSig[0], song.timeSig[1]);
  pushVar(out, song.pickupBeats * LATTICE);
  out.push(song.keySig & 0xff);
  const notes = [...song.notes].sort((a, b) => a.beat - b.beat);
  pushVar(out, notes.length);
  let prev = 0;
  for (const n of notes) {
    const start = Math.round(n.beat * LATTICE);
    out.push(n.midi & 0x7f);
    pushVar(out, start - prev);
    pushVar(out, n.beats * LATTICE);
    prev = start;
  }
  let bin = '';
  for (const b of out) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeSong(s: string): Song | null {
  try {
    if (!/^[A-Za-z0-9_-]+$/.test(s)) return null;
    const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    let p = 0;
    const byte = (): number => {
      const v = bytes[p++];
      if (v === undefined) throw new Error('eof');
      return v;
    };
    const varint = (): number => {
      let v = 0;
      let mul = 1;
      for (let i = 0; i < 5; i++) {
        const c = byte();
        v += (c & 0x7f) * mul;
        if (c < 0x80) return v;
        mul *= 128;
      }
      throw new Error('varint');
    };
    if (byte() !== VERSION) return null;
    const tl = varint();
    if (p + tl > bytes.length) return null;
    const title = new TextDecoder('utf-8', { fatal: true }).decode(bytes.slice(p, p + tl));
    p += tl;
    const bpm = ((byte() << 8) | byte()) / 10;
    const num = byte();
    const den = byte();
    if (![2, 3, 4, 6].includes(num) || ![4, 8].includes(den)) return null;
    const pickupBeats = varint() / LATTICE;
    const k = byte();
    const keySig = k > 127 ? k - 256 : k;
    const count = varint();
    if (count > bytes.length) return null;
    const notes: Note[] = [];
    let start = 0;
    for (let i = 0; i < count; i++) {
      const midi = byte();
      start += varint();
      const len = varint();
      notes.push({ midi, beat: start / LATTICE, beats: len / LATTICE });
    }
    if (p !== bytes.length) return null;
    const song: Song = {
      id: `rec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      title, bpm, notes, timeSig: [num, den] as TimeSig, pickupBeats, keySig,
      source: 'recorded', createdAt: Date.now(),
    };
    return isValidSong(song) ? song : null;
  } catch {
    return null;
  }
}
