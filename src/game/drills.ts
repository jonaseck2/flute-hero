import { hintName as nameOf } from '../song/noteNames';
import { shiftKeySig } from '../song/instruments';
import type { Note, Song } from '../song/types';
import { barLength } from '../song/constants';

/** Structurally compatible with Weakness in weakness.ts. */
export type WeaknessInput = {
  kind: 'note' | 'transition' | 'air' | 'tonguing' | 'rhythm' | 'dotted' | 'crisp';
  midi?: number;
  from?: number;
  to?: number;
  airDir?: 'sharp' | 'flat' | 'wobble';
  noteBeats?: number;
};

export type Drill = {
  kind: WeaknessInput['kind'];
  title: string;
  song: Song | null;
  air?: { midi: number; holdS: number; bandCents: number };
};

const MIN_S = 20;
const MAX_S = 40;
const MIN_MIDI = 60;
const MAX_MIDI = 86;
const LATTICE = 12;
const clampMidi = (m: number): number => Math.max(MIN_MIDI, Math.min(MAX_MIDI, Math.round(m)));
const snap = (b: number): number => Math.round(b * LATTICE) / LATTICE;
const barLen = (s: Song): number => barLength(s.timeSig);

/** Repeats a unit (notes from beat 0, length `len`) until it lasts at least MIN_S, never beyond MAX_S. */
function fill(unit: Note[], len: number, bpm: number): Note[] {
  const spb = 60 / bpm;
  const out: Note[] = [];
  const unitEnd = Math.max(...unit.map((n) => n.beat + n.beats));
  let reps = 0;
  while (reps === 0 || (((reps - 1) * len + unitEnd) * spb < MIN_S && (reps * len + unitEnd) * spb <= MAX_S)) {
    for (const n of unit) out.push({ midi: n.midi, beat: snap(n.beat + reps * len), beats: n.beats });
    reps++;
  }
  return out;
}

function drillSong(source: Song, title: string, unit: Note[], len: number): Song {
  return {
    id: `drill-${source.id}-${title}`,
    title,
    bpm: source.bpm,
    notes: fill(unit, len, source.bpm),
    timeSig: source.timeSig,
    pickupBeats: 0,
    keySig: source.keySig,
    source: 'library',
    createdAt: source.createdAt,
  };
}

/** The note repeated on four beats, then four source notes around its first occurrence. */
function noteUnit(midi: number, source: Song): { unit: Note[]; len: number } {
  const unit: Note[] = [0, 1, 2, 3].map((beat) => ({ midi, beat, beats: 1 }));
  const sorted = [...source.notes].sort((a, b) => a.beat - b.beat);
  const at = Math.max(0, sorted.findIndex((n) => n.midi === midi));
  const start = Math.min(at, Math.max(0, sorted.length - 4));
  sorted.slice(start, start + 4).forEach((n, i) => unit.push({ midi: n.midi, beat: 4 + i, beats: 1 }));
  return { unit, len: 8 };
}

/** `shift` = semitones from the stored song to what the player reads (see totalShift): titles name notes as read. */
export function makeDrill(w: WeaknessInput, source: Song, shift = 0): Drill {
  const k = shiftKeySig(source.keySig, shift);
  const hintName = (midi: number, keySig: number): string => nameOf(midi + shift, keySig);
  switch (w.kind) {
    case 'air': {
      const midi = clampMidi(w.midi ?? source.notes[0]!.midi);
      return { kind: 'air', title: `Long tone: ${hintName(midi, k)}`, song: null, air: { midi, holdS: 4, bandCents: 15 } };
    }
    case 'note': {
      const midi = clampMidi(w.midi ?? source.notes[0]!.midi);
      const { unit, len } = noteUnit(midi, source);
      const title = `Note: ${hintName(midi, k)}`;
      return { kind: 'note', title, song: drillSong(source, title, unit, len) };
    }
    case 'transition': {
      const a = clampMidi(w.from ?? source.notes[0]!.midi);
      const b = clampMidi(w.to ?? source.notes[1]?.midi ?? a);
      const unit: Note[] = [];
      for (let i = 0; i < 8; i++) unit.push({ midi: i % 2 === 0 ? a : b, beat: i, beats: 1 });
      const title = `${hintName(a, k)} → ${hintName(b, k)}`;
      return { kind: 'transition', title, song: drillSong(source, title, unit, 8) };
    }
    case 'tonguing': {
      const midi = clampMidi(w.midi ?? source.notes[0]!.midi);
      const unit: Note[] = [];
      for (let i = 0; i < 8; i++) unit.push({ midi, beat: i * 0.5, beats: 0.5 });
      const title = `Tonguing: ${hintName(midi, k)}`;
      return { kind: 'tonguing', title, song: drillSong(source, title, unit, 5) };
    }
    case 'dotted': {
      // Four bars of 0.75 + 0.25 pairs, pitches cycling through the source's notes.
      const beats = Math.round(4 * barLen(source));
      // Equal neighbours are collapsed: a sixteenth repeat is the crisp drill's job, and the detector misses some.
      const p = source.notes.map((n) => clampMidi(n.midi)).filter((m, i, a) => i === 0 || m !== a[i - 1]);
      while (p.length > 1 && p[p.length - 1] === p[0]) p.pop();
      if (p.length < 2) p.push(p[0]! + 2 <= MAX_MIDI ? p[0]! + 2 : p[0]! - 2);
      const unit: Note[] = [];
      for (let b = 0; b < beats; b++) {
        unit.push({ midi: p[(2 * b) % p.length]!, beat: b, beats: 0.75 });
        unit.push({ midi: p[(2 * b + 1) % p.length]!, beat: snap(b + 0.75), beats: 0.25 });
      }
      const title = 'Dotted rhythm';
      return { kind: 'dotted', title, song: drillSong(source, title, unit, beats) };
    }
    case 'crisp': {
      // Two groups of eight sixteenths on one note, a half-beat rest between them.
      const midi = clampMidi(w.midi ?? source.notes[0]!.midi);
      const unit: Note[] = [];
      for (const start of [0, 2.5]) for (let i = 0; i < 8; i++) unit.push({ midi, beat: start + i * 0.25, beats: 0.25 });
      const title = `Crisp: ${hintName(midi, k)}`;
      return { kind: 'crisp', title, song: drillSong(source, title, unit, 5) };
    }
    case 'rhythm': {
      const bl = barLen(source);
      const barOf = (n: Note): number => Math.max(0, Math.floor((n.beat - source.pickupBeats) / bl + 1e-9));
      const hits = new Map<number, number>();
      for (const n of source.notes) if (Math.abs(n.beats - (w.noteBeats ?? 1)) < 1e-6) hits.set(barOf(n), (hits.get(barOf(n)) ?? 0) + 1);
      let idx = 0, most = 0;
      for (const [bar, c] of [...hits].sort((a, b) => a[0] - b[0])) if (c > most) { idx = bar; most = c; }
      const lo = source.pickupBeats + idx * bl;
      let unit: Note[] = source.notes
        .filter((n) => n.beat >= lo - 1e-6 && n.beat < lo + bl - 1e-6)
        .map((n) => ({ midi: n.midi, beat: snap(n.beat - lo), beats: Math.min(n.beats, snap(lo + bl - n.beat)) }));
      if (unit.length === 0) unit = [{ midi: source.notes[0]!.midi, beat: 0, beats: bl }];
      const title = `Rhythm: bar ${idx + 1}`;
      return { kind: 'rhythm', title, song: drillSong(source, title, unit, bl) };
    }
  }
}
