import type { Note, Song, TimeSig } from '../song/types';
import { deriveKeySig } from '../song/keySig';

/** Editor state. `length` is the selected note length in beats; `dotted` adds half of it. */
export type EditorState = { notes: Note[]; cursorBeat: number; length: number; dotted: boolean; history: Note[][] };
/** 4, 2, 1, 0.5, 0.25 or 1/3. TypeScript has no literal type for 1/3, so `reduce` checks the value. */
export type EntryLength = number;
export type EditorAction =
  | { t: 'note'; midi: number }
  | { t: 'rest' }
  | { t: 'length'; beats: EntryLength }
  | { t: 'dot' }
  | { t: 'tie' }
  | { t: 'undo' }
  | { t: 'delete' };

export const ENTRY_LENGTHS: EntryLength[] = [4, 2, 1, 0.5, 0.25, 1 / 3];
export const ENTRY_LOW = 60;
export const ENTRY_HIGH = 86;

/** Snap to the 1/12-beat lattice, which also removes float drift (1/3 + 1/3 + 1/3 = 1). */
const snap = (x: number): number => Math.round(x * 12) / 12;
const lastEnd = (notes: Note[]): number => {
  const n = notes[notes.length - 1];
  return n ? snap(n.beat + n.beats) : 0;
};
// A dotted sixteenth (0.375) is off the lattice, so the dot does not apply to it.
const canDot = (length: number): boolean => length !== 0.25;
const duration = (s: EditorState): number => snap(s.length * (s.dotted ? 1.5 : 1));

/** An empty editor, or one that continues after `notes` (editing a saved song). */
export function initialState(notes: Note[] = []): EditorState {
  const sorted = [...notes].sort((a, b) => a.beat - b.beat).map((n) => ({ ...n }));
  return { notes: sorted, cursorBeat: lastEnd(sorted), length: 1, dotted: false, history: [] };
}

function edit(s: EditorState, notes: Note[], cursorBeat: number): EditorState {
  return { ...s, notes, cursorBeat, history: [...s.history, s.notes] };
}

export function reduce(s: EditorState, a: EditorAction): EditorState {
  switch (a.t) {
    case 'note': {
      if (!Number.isInteger(a.midi) || a.midi < ENTRY_LOW || a.midi > ENTRY_HIGH) return s;
      const beats = duration(s);
      return edit(s, [...s.notes, { midi: a.midi, beat: s.cursorBeat, beats }], snap(s.cursorBeat + beats));
    }
    case 'rest':
      return edit(s, s.notes, snap(s.cursorBeat + duration(s)));
    case 'length':
      if (!ENTRY_LENGTHS.includes(a.beats)) return s;
      return { ...s, length: a.beats, dotted: false };
    case 'dot':
      return { ...s, dotted: canDot(s.length) ? !s.dotted : false };
    case 'tie': {
      // A tied note of the same pitch: the last note grows by the current length.
      const last = s.notes[s.notes.length - 1];
      if (!last || lastEnd(s.notes) !== s.cursorBeat) return s;
      const beats = duration(s);
      const notes = [...s.notes.slice(0, -1), { ...last, beats: snap(last.beats + beats) }];
      return edit(s, notes, snap(s.cursorBeat + beats));
    }
    case 'delete': {
      const end = lastEnd(s.notes);
      if (s.cursorBeat > end) return edit(s, s.notes, end);
      const last = s.notes[s.notes.length - 1];
      if (!last) return s;
      return edit(s, s.notes.slice(0, -1), last.beat);
    }
    case 'undo': {
      const prev = s.history[s.history.length - 1];
      if (!prev) return s;
      const history = s.history.slice(0, -1);
      // Rest (or delete of a rest): the notes did not change, so the cursor goes back to the last note's end.
      if (prev === s.notes) return { ...s, notes: prev, cursorBeat: lastEnd(prev), history };
      let cursorBeat: number;
      // Undo a note: the cursor goes back to where that note started (a rest before it stays).
      if (prev.length < s.notes.length) cursorBeat = s.notes[s.notes.length - 1]!.beat;
      // Undo a tie: the cursor goes back by the length the tie added.
      else if (prev.length === s.notes.length) cursorBeat = snap(s.cursorBeat - lastEnd(s.notes) + lastEnd(prev));
      // Undo a delete of a note: the cursor was at that note's end.
      else cursorBeat = lastEnd(prev);
      return { ...s, notes: prev, cursorBeat, history };
    }
  }
}

/** The entered notes as a song. Pass `id` to keep the id of a song being edited. */
export function toSong(s: EditorState, meta: { title: string; bpm: number; timeSig: TimeSig; pickupBeats: number; id?: string }): Song {
  const notes = s.notes.map((n) => ({ ...n }));
  return {
    id: meta.id ?? crypto.randomUUID(),
    title: meta.title,
    bpm: meta.bpm,
    notes,
    timeSig: meta.timeSig,
    pickupBeats: meta.pickupBeats,
    keySig: deriveKeySig(notes),
    source: 'recorded',
    origin: 'editor',
    createdAt: Date.now(),
  };
}
