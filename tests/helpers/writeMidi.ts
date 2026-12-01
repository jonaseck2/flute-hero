import type { Song, TimeSig } from '../../src/song/types';

/** A note in ticks. */
export type MidiNote = { midi: number; start: number; len: number };
export type SmfTrack = { name?: string; channel?: number; notes: MidiNote[] };
export type SmfSpec = { format?: 0 | 1; tpq: number; bpm: number; timeSig: TimeSig; keySig: number; tracks: SmfTrack[] };

const vlq = (n: number): number[] => {
  const out = [n & 0x7f];
  for (n >>>= 7; n > 0; n >>>= 7) out.unshift((n & 0x7f) | 0x80);
  return out;
};
const ascii = (s: string): number[] => [...new TextEncoder().encode(s)];
const u32 = (n: number): number[] => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];

type Ev = { tick: number; order: number; bytes: number[]; status?: number };

function chunk(id: string, body: number[]): number[] {
  return [...ascii(id), ...u32(body.length), ...body];
}

function trackBody(events: Ev[]): number[] {
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);
  const out: number[] = [];
  let tick = 0;
  let running = -1;
  for (const e of events) {
    out.push(...vlq(e.tick - tick));
    tick = e.tick;
    if (e.status !== undefined) {
      // Running status: repeat the status byte only when it changes.
      if (e.status !== running) out.push(e.status);
      running = e.status;
    } else running = -1;
    out.push(...e.bytes);
  }
  out.push(0, 0xff, 0x2f, 0);
  return out;
}

function metaEvents(spec: SmfSpec): Ev[] {
  const us = Math.round(60_000_000 / spec.bpm);
  const [num, den] = spec.timeSig;
  return [
    { tick: 0, order: 0, bytes: [0xff, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255] },
    { tick: 0, order: 0, bytes: [0xff, 0x58, 4, num, Math.log2(den), 24, 8] },
    { tick: 0, order: 0, bytes: [0xff, 0x59, 2, spec.keySig & 255, 0] },
  ];
}

function noteEvents(t: SmfTrack): Ev[] {
  const ch = t.channel ?? 0;
  const evs: Ev[] = [];
  if (t.name) {
    const name = ascii(t.name);
    evs.push({ tick: 0, order: 0, bytes: [0xff, 0x03, ...vlq(name.length), ...name] });
  }
  for (const n of t.notes) {
    // Note-off as note-on with velocity 0, so running status carries through.
    evs.push({ tick: n.start, order: 2, status: 0x90 | ch, bytes: [n.midi, 80] });
    evs.push({ tick: n.start + n.len, order: 1, status: 0x90 | ch, bytes: [n.midi, 0] });
  }
  return evs;
}

/** A Standard MIDI File from explicit tracks. Format 1 puts the meta events in a conductor track. */
export function writeSmf(spec: SmfSpec): Uint8Array {
  const format = spec.format ?? 1;
  const tracks: number[][] = [];
  if (format === 0) {
    tracks.push(trackBody([...metaEvents(spec), ...spec.tracks.flatMap(noteEvents)]));
  } else {
    tracks.push(trackBody(metaEvents(spec)));
    for (const t of spec.tracks) tracks.push(trackBody(noteEvents(t)));
  }
  const header = chunk('MThd', [0, format, 0, tracks.length, (spec.tpq >> 8) & 255, spec.tpq & 255]);
  return new Uint8Array([...header, ...tracks.flatMap((b) => chunk('MTrk', b))]);
}

/** Bar-line offset in beats: a song with a pickup starts that many beats before bar 1. */
export function pickupOffset(song: Song): number {
  const bar = (song.timeSig[0] * 4) / song.timeSig[1];
  return song.pickupBeats > 0 ? bar - song.pickupBeats : 0;
}

/** A song as a format-1 MIDI file, with tick 0 on a bar line. */
export function writeMidi(song: Song, tpq = 480): Uint8Array {
  const off = pickupOffset(song);
  const notes = song.notes.map((n) => ({
    midi: n.midi,
    start: Math.round((n.beat + off) * tpq),
    len: Math.round(n.beats * tpq),
  }));
  return writeSmf({ tpq, bpm: song.bpm, timeSig: song.timeSig, keySig: song.keySig, tracks: [{ name: song.title, notes }] });
}
