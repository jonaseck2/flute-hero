import { describe, expect, it } from 'vitest';
import { matchNotes, playbackSong } from '../../src/ui/concertPlayback';
import { INSTRUMENTS } from '../../src/song/instruments';
import type { Song } from '../../src/song/types';
import { LEAD_BEATS } from '../../src/song/constants';

// 60-64 fits the soprano as written (60-86) but the alto (65-91) only an octave up.
const stored: Song = {
  id: 's',
  title: 's',
  bpm: 60,
  notes: [60, 62, 64].map((midi, i) => ({ midi, beat: i, beats: 1 })),
  timeSig: [4, 4],
  pickupBeats: 0,
  keySig: 0,
  source: 'recorded',
  createdAt: 0,
};
/** Graded onsets at the notes' own times, as concert recording writes them (t = 0 at the lead-in start). */
const timeline = (midis: number[]) => midis.map((midi, i) => ({ t: LEAD_BEATS + i, midi, grade: 'hit' as never }));

describe('matchNotes', () => {
  it('matches each graded onset to the nearest note of the same pitch', () => {
    expect(matchNotes(stored, { tempo: 1, timeline: timeline([60, 62, 64]) })).toEqual([true, true, true]);
  });
  it('ignores ungraded entries and wrong pitches', () => {
    const tl = [{ t: LEAD_BEATS, midi: 60, grade: null }, { t: LEAD_BEATS + 1, midi: 63, grade: 'hit' as never }];
    expect(matchNotes(stored, { tempo: 1, timeline: tl })).toEqual([false, false, false]);
  });
  it('rejects an onset further than 0.45 s from the note', () => {
    const tl = [{ t: LEAD_BEATS + 0.6, midi: 60, grade: 'hit' as never }];
    expect(matchNotes(stored, { tempo: 1, timeline: tl })).toEqual([false, false, false]);
  });
});

describe('playbackSong', () => {
  const sopranoPerf = { transpose: 0, instrument: 'soprano' as const };
  it('uses the recorded instrument, so a soprano recording replayed on an alto still matches', () => {
    const song = playbackSong(stored, sopranoPerf, INSTRUMENTS.alto);
    expect(song.notes.map((n) => n.midi)).toEqual([60, 62, 64]);
    expect(matchNotes(song, { tempo: 1, timeline: timeline([60, 62, 64]) })).toEqual([true, true, true]);
  });
  it('an alto recording replayed on a soprano matches too', () => {
    const song = playbackSong(stored, { transpose: 0, instrument: 'alto' }, INSTRUMENTS.soprano);
    expect(song.notes.map((n) => n.midi)).toEqual([72, 74, 76]);
  });
  it('old records without an instrument use the current one', () => {
    const song = playbackSong(stored, { transpose: 0 }, INSTRUMENTS.alto);
    expect(song.notes.map((n) => n.midi)).toEqual([72, 74, 76]);
  });
  it('applies the recorded key shift first', () => {
    expect(playbackSong(stored, { transpose: 2, instrument: 'soprano' }, INSTRUMENTS.soprano).notes.map((n) => n.midi)).toEqual([62, 64, 66]);
  });
});
