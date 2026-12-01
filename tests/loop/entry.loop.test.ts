import { describe, expect, it } from 'vitest';
import type { TrackEvent } from '../../src/audio/tracker';
import { initialState, reduce, toSong, type EditorAction } from '../../src/entry/editorModel';
import { LIBRARY } from '../../src/library/songs';
import type { Song } from '../../src/song/types';
import { isValidSong } from '../../src/song/validate';
import { songToActions } from '../helpers/enterSong';
import { plannedNotes, renderPerformance } from '../helpers/virtualPlayer';
import { runOffline, trackOffline } from '../helpers/offline';

const RATE = 48000;
type Onset = Extract<TrackEvent, { type: 'onset' }>;

/** Enter the key presses in the editor, then play the saved song with the virtual player and detect it. */
function enterAndPlay(actions: EditorAction[], bpm: number) {
  const song: Song = toSong(actions.reduce(reduce, initialState()), { title: 'Entered', bpm, timeSig: [4, 4], pickupBeats: 0 });
  const onsets = trackOffline(runOffline(renderPerformance(song), RATE)).filter((e): e is Onset => e.type === 'onset');
  return { song, onsets, plan: plannedNotes(song) };
}

function expectOneToOne({ song, onsets, plan }: ReturnType<typeof enterAndPlay>, maxMs: number): void {
  expect(isValidSong(song)).toBe(true);
  expect(onsets).toHaveLength(song.notes.length);
  onsets.forEach((o, i) => {
    expect(o.midi).toBe(plan[i]!.midi);
    expect(Math.abs(o.t - plan[i]!.start)).toBeLessThanOrEqual(maxMs / 1000);
  });
}

describe('closed loop: an entered song is detected 1:1', () => {
  it('blinka-lilla-stjarna entered key by key: one onset per note, right pitch, within 30 ms', () => {
    const lib = LIBRARY.find((s) => s.id === 'blinka-lilla-stjarna')!;
    const r = enterAndPlay(songToActions(lib.notes), lib.bpm);
    expect(r.song.notes).toEqual(lib.notes);
    expectOneToOne(r, 30);
  });

  // Measured 2026-12-01 at 90 bpm: onset lags 9.3-31.6 ms (800-sample frame grid). The bound is the
  // jingle-bells bound in closedLoop.test.ts (library maximum 42 ms). The app's window is 250 ms.
  it('a generated line with dotted notes, triplets, ties and rests: one onset per note within 45 ms', () => {
    const a: EditorAction[] = [
      { t: 'dot' }, { t: 'note', midi: 67 }, { t: 'length', beats: 0.5 }, { t: 'note', midi: 69 },
      { t: 'length', beats: 1 / 3 }, { t: 'note', midi: 71 }, { t: 'note', midi: 72 }, { t: 'note', midi: 74 },
      { t: 'length', beats: 1 }, { t: 'note', midi: 76 }, { t: 'tie' }, { t: 'rest' },
      { t: 'length', beats: 0.25 }, { t: 'note', midi: 74 }, { t: 'note', midi: 72 }, { t: 'note', midi: 71 }, { t: 'note', midi: 69 },
      { t: 'length', beats: 2 }, { t: 'note', midi: 67 },
    ];
    const r = enterAndPlay(a, 90);
    expect(r.song.notes.map((n) => n.beats)).toEqual([1.5, 0.5, 1 / 3, 1 / 3, 1 / 3, 2, 0.25, 0.25, 0.25, 0.25, 2]);
    expectOneToOne(r, 45);
  });
});
