import type { TimeSig } from '../song/types';
import { supportedSig, topLine, type ImportLine, type RawNote } from './importSong';

class Reader {
  pos = 0;
  constructor(readonly b: Uint8Array, readonly end = b.length) {}
  u8(): number {
    if (this.pos >= this.end) throw new Error('eof');
    return this.b[this.pos++]!;
  }
  u16(): number { return (this.u8() << 8) | this.u8(); }
  u32(): number { return ((this.u16() << 16) | this.u16()) >>> 0; }
  vlq(): number {
    let n = 0;
    for (let i = 0; i < 4; i++) {
      const x = this.u8();
      n = (n << 7) | (x & 0x7f);
      if (!(x & 0x80)) return n;
    }
    throw new Error('bad vlq');
  }
  str(n: number): string {
    if (this.pos + n > this.end) throw new Error('eof');
    const s = new TextDecoder().decode(this.b.subarray(this.pos, this.pos + n));
    this.pos += n;
    return s;
  }
}

type Meta<T> = { tick: number; value: T } | null;
const earliest = <T>(cur: Meta<T>, tick: number, value: T): Meta<T> => (!cur || tick < cur.tick ? { tick, value } : cur);

/**
 * Standard MIDI File, format 0, 1 or 2: one line per track and channel (the drum channel 10 is
 * skipped). Tempo, time and key signature come from their earliest event in any track.
 * A corrupt or unsupported file gives [].
 */
export function parseMidi(bytes: Uint8Array): ImportLine[] {
  try {
    return read(bytes);
  } catch {
    return [];
  }
}

function read(bytes: Uint8Array): ImportLine[] {
  const r = new Reader(bytes);
  if (r.str(4) !== 'MThd') return [];
  const hlen = r.u32();
  r.u16(); // format: 0, 1 and 2 read the same way here.
  const ntrks = r.u16();
  const division = r.u16();
  if (division & 0x8000 || division === 0) return []; // SMPTE time is not supported.
  r.pos = 8 + hlen;

  let tempo: Meta<number> = null;
  let sig: Meta<TimeSig> = null;
  let key: Meta<number> = null;
  const groups: { label: string; notes: RawNote[] }[] = [];

  for (let t = 0; t < ntrks && r.pos < bytes.length; t++) {
    const id = r.str(4);
    const len = r.u32();
    const end = r.pos + len;
    if (end > bytes.length) break; // A truncated track ends the file; keep the tracks read so far.
    if (id !== 'MTrk') {
      r.pos = end;
      t--;
      continue;
    }
    const tr = new Reader(bytes, end);
    tr.pos = r.pos;
    let tick = 0;
    let running = 0;
    let name = '';
    const open = new Map<number, number[]>(); // channel*128+midi -> start ticks
    const byCh = new Map<number, RawNote[]>();
    const close = (ch: number, midi: number, at: number): void => {
      const starts = open.get(ch * 128 + midi);
      const start = starts?.shift();
      if (start === undefined) return;
      const list = byCh.get(ch) ?? [];
      list.push({ midi, startQ: start / division, lenQ: (at - start) / division });
      byCh.set(ch, list);
    };
    while (tr.pos < end) {
      tick += tr.vlq();
      let status = tr.u8();
      if (status < 0x80) {
        if (!running) throw new Error('running status without status');
        status = running;
        tr.pos--;
      }
      if (status === 0xff) {
        const type = tr.u8();
        const n = tr.vlq();
        const at = tr.pos;
        if (at + n > end) throw new Error('truncated meta');
        if (type === 0x51 && n >= 3) tempo = earliest(tempo, tick, 60_000_000 / ((tr.u8() << 16) | tr.u16()));
        else if (type === 0x58 && n >= 2) {
          const num = tr.u8();
          sig = earliest(sig, tick, supportedSig(num, 2 ** tr.u8()));
        } else if (type === 0x59 && n >= 1) key = earliest(key, tick, (tr.u8() << 24) >> 24);
        else if (type === 0x03 && !name) name = tr.str(n).trim();
        tr.pos = at + n;
        if (type === 0x2f) break;
        continue;
      }
      if (status === 0xf0 || status === 0xf7) {
        tr.pos += tr.vlq();
        continue;
      }
      if (status >= 0xf0) throw new Error('bad status');
      running = status;
      const kind = status & 0xf0;
      const ch = status & 0x0f;
      const d1 = tr.u8();
      const d2 = kind === 0xc0 || kind === 0xd0 ? 0 : tr.u8();
      if (kind === 0x90 && d2 > 0) {
        const k = ch * 128 + d1;
        const starts = open.get(k) ?? [];
        starts.push(tick);
        open.set(k, starts);
      } else if (kind === 0x80 || kind === 0x90) close(ch, d1, tick);
    }
    // Notes still sounding at the end of the track end there.
    for (const k of [...open.keys()]) while (open.get(k)?.length) close(Math.floor(k / 128), k % 128, tick);
    r.pos = end;
    const chans = [...byCh.keys()].filter((c) => c !== 9).sort((a, b) => a - b);
    for (const ch of chans) {
      const base = name || `Track ${t + 1}`;
      groups.push({ label: chans.length > 1 ? `${base} · channel ${ch + 1}` : base, notes: byCh.get(ch)! });
    }
  }

  const bpm = tempo?.value ?? 120;
  const timeSig = sig?.value ?? ([4, 4] as TimeSig);
  const keySig = key?.value ?? 0;
  return groups
    .map((g) => topLine(g.notes))
    .map((notes, i) => ({ label: groups[i]!.label, noteCount: notes.length, notes, bpm, timeSig, keySig }))
    .filter((l) => l.noteCount > 0);
}
