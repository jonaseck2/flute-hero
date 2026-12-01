import { describe, it, expect } from 'vitest';
import { initialState, reduce, toSong, type EditorAction, type EditorState } from '../../src/entry/editorModel';
import { songToActions } from '../helpers/enterSong';
import { LIBRARY } from '../../src/library/songs';
import { isValidSong } from '../../src/song/validate';

const run = (actions: EditorAction[], s: EditorState = initialState()): EditorState => actions.reduce(reduce, s);
const META = { title: 'T', bpm: 100, timeSig: [4, 4] as [4, 4], pickupBeats: 0 };
const onLattice = (x: number): boolean => Math.abs(x * 12 - Math.round(x * 12)) < 1e-9;

describe('editor reducer', () => {
  it('starts empty, quarter length, cursor 0', () => {
    expect(initialState()).toEqual({ notes: [], cursorBeat: 0, length: 1, dotted: false, history: [] });
  });

  it('note appends at the cursor with the current length and advances the cursor', () => {
    const s = run([{ t: 'note', midi: 67 }, { t: 'length', beats: 2 }, { t: 'note', midi: 69 }]);
    expect(s.notes).toEqual([{ midi: 67, beat: 0, beats: 1 }, { midi: 69, beat: 1, beats: 2 }]);
    expect(s.cursorBeat).toBe(3);
  });

  it('ignores a key outside 60-86', () => {
    const s = run([{ t: 'note', midi: 59 }, { t: 'note', midi: 87 }]);
    expect(s.notes).toEqual([]);
    expect(s.history).toEqual([]);
  });

  it('rest advances the cursor without a note', () => {
    const s = run([{ t: 'note', midi: 67 }, { t: 'rest' }, { t: 'note', midi: 69 }]);
    expect(s.notes).toEqual([{ midi: 67, beat: 0, beats: 1 }, { midi: 69, beat: 2, beats: 1 }]);
    expect(s.cursorBeat).toBe(3);
  });

  it('dotted quarter is 1.5 beats; a new length clears the dot', () => {
    const s = run([{ t: 'dot' }, { t: 'note', midi: 67 }]);
    expect(s.notes[0]).toEqual({ midi: 67, beat: 0, beats: 1.5 });
    expect(s.dotted).toBe(true);
    const t = run([{ t: 'length', beats: 0.5 }], s);
    expect(t.dotted).toBe(false);
    expect(run([{ t: 'dot' }, { t: 'dot' }]).dotted).toBe(false);
  });

  it('dot is a no-op on a sixteenth (a dotted sixteenth is off the 1/12 lattice)', () => {
    expect(run([{ t: 'length', beats: 0.25 }, { t: 'dot' }]).dotted).toBe(false);
  });

  it('triplet eighths land on thirds of a beat', () => {
    const s = run([{ t: 'length', beats: 1 / 3 }, { t: 'note', midi: 67 }, { t: 'note', midi: 69 }, { t: 'note', midi: 71 }, { t: 'note', midi: 72 }]);
    expect(s.notes.map((n) => n.beat)).toEqual([0, 1 / 3, 2 / 3, 1]);
    for (const n of s.notes) expect(onLattice(n.beat) && onLattice(n.beats)).toBe(true);
    expect(s.cursorBeat).toBe(4 / 3);
  });

  it('tie extends the last note by the current length (one longer note of the same pitch)', () => {
    const s = run([{ t: 'note', midi: 67 }, { t: 'length', beats: 0.5 }, { t: 'tie' }]);
    expect(s.notes).toEqual([{ midi: 67, beat: 0, beats: 1.5 }]);
    expect(s.cursorBeat).toBe(1.5);
  });

  it('tie after a rest or with no notes does nothing', () => {
    expect(run([{ t: 'tie' }]).notes).toEqual([]);
    const s = run([{ t: 'note', midi: 67 }, { t: 'rest' }, { t: 'tie' }]);
    expect(s.notes).toEqual([{ midi: 67, beat: 0, beats: 1 }]);
    expect(s.cursorBeat).toBe(2);
  });

  it('undo restores the previous notes and cursor after each kind of edit', () => {
    const a = run([{ t: 'note', midi: 67 }, { t: 'rest' }, { t: 'note', midi: 69 }]);
    const b = reduce(a, { t: 'undo' });
    expect(b.notes).toEqual([{ midi: 67, beat: 0, beats: 1 }]);
    expect(b.cursorBeat).toBe(2);
    const c = reduce(b, { t: 'undo' });
    expect(c.notes).toEqual([{ midi: 67, beat: 0, beats: 1 }]);
    expect(c.cursorBeat).toBe(1);
    const d = reduce(c, { t: 'undo' });
    expect(d.notes).toEqual([]);
    expect(d.cursorBeat).toBe(0);
    expect(reduce(d, { t: 'undo' })).toEqual(d);

    const tied = run([{ t: 'note', midi: 67 }, { t: 'tie' }]);
    expect(reduce(tied, { t: 'undo' })).toMatchObject({ notes: [{ midi: 67, beat: 0, beats: 1 }], cursorBeat: 1 });
  });

  it('delete removes a trailing rest first, then the last note; undo brings it back', () => {
    const s = run([{ t: 'note', midi: 67 }, { t: 'note', midi: 69 }, { t: 'rest' }]);
    const a = reduce(s, { t: 'delete' });
    expect(a.notes).toHaveLength(2);
    expect(a.cursorBeat).toBe(2);
    const b = reduce(a, { t: 'delete' });
    expect(b.notes).toEqual([{ midi: 67, beat: 0, beats: 1 }]);
    expect(b.cursorBeat).toBe(1);
    expect(reduce(b, { t: 'undo' })).toMatchObject({ notes: a.notes, cursorBeat: 2 });
    expect(reduce(initialState(), { t: 'delete' })).toEqual(initialState());
  });

  it('undo of two consecutive rests removes one rest at a time', () => {
    const s = run([{ t: 'note', midi: 67 }, { t: 'rest' }, { t: 'rest' }]);
    expect(s.cursorBeat).toBe(3);
    const a = reduce(s, { t: 'undo' });
    expect(a.cursorBeat).toBe(2);
    expect(reduce(a, { t: 'undo' }).cursorBeat).toBe(1);
  });

  it('undo of a delete of a trailing rest puts the cursor back after the rest', () => {
    const s = run([{ t: 'note', midi: 67 }, { t: 'rest' }, { t: 'delete' }]);
    expect(s.cursorBeat).toBe(1);
    expect(reduce(s, { t: 'undo' }).cursorBeat).toBe(2);
  });

  it('initialState(notes) puts the cursor after the last note', () => {
    expect(initialState([{ midi: 67, beat: 1, beats: 2 }]).cursorBeat).toBe(3);
  });
});

describe('toSong', () => {
  it('builds a valid recorded song with origin editor and a derived key signature', () => {
    const s = run([{ t: 'note', midi: 67 }, { t: 'note', midi: 66 }]);
    const song = toSong(s, { ...META, title: 'Mine' });
    expect(song).toMatchObject({ title: 'Mine', bpm: 100, timeSig: [4, 4], pickupBeats: 0, keySig: 1, source: 'recorded', origin: 'editor' });
    expect(isValidSong(song)).toBe(true);
    expect(toSong(s, { ...META, id: 'keep' }).id).toBe('keep');
  });

  it('entering blinka-lilla-stjarna key by key gives the library notes', () => {
    const lib = LIBRARY.find((x) => x.id === 'blinka-lilla-stjarna')!;
    const actions = songToActions(lib.notes);
    expect(actions.filter((a) => a.t === 'note')).toHaveLength(lib.notes.length);
    const song = toSong(run(actions), { title: lib.title, bpm: lib.bpm, timeSig: lib.timeSig, pickupBeats: lib.pickupBeats });
    expect(song.notes).toEqual(lib.notes);
  });

  it('songToActions round-trips every library song made of enterable lengths', () => {
    for (const lib of LIBRARY) {
      const actions = songToActions(lib.notes);
      // The editor has no slur entry, so printed slurs (amazing-grace) are not carried. Follow-up in the progression tracker.
      expect(run(actions).notes, lib.id).toEqual(lib.notes.map(({ slur: _slur, ...n }) => n));
    }
  });
});
