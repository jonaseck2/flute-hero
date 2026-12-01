import { describe, expect, it } from 'vitest';
import { LIBRARY } from '../../src/library/songs';
import { keyFacts, keyTonic, noteWithOctave } from '../../src/song/keyFacts';
import { fingeringFor } from '../../src/song/fingering';
import { INSTRUMENTS, SOPRANO } from '../../src/song/instruments';
import { playableKeys } from '../../src/song/transpose';
import type { Song } from '../../src/song/types';

// Anthem-like: B3 to F5 in C, with enough notes at the fingering table's half-thumb pitches to count.
const MIDIS = [59, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 71, 66 - 7 + 0, 77, 59, 77];
const song: Song = {
  id: 'anthem', title: 'a', bpm: 100, notes: MIDIS.map((m, i) => ({ midi: m, beat: i, beats: 1 })), timeSig: [4, 4],
  pickupBeats: 0, keySig: 0, source: 'recorded', createdAt: 0,
};

describe('keyFacts', () => {
  it('names notes with the octave', () => {
    expect(noteWithOctave(66, 1)).toBe('F♯4');
    expect(noteWithOctave(84, 1)).toBe('C6');
    expect(noteWithOctave(70, -1)).toBe('B♭4');
  });
  it('names major keys from the signature', () => {
    expect([0, 1, 2, -1, -3, 6, -6].map(keyTonic)).toEqual(['C', 'G', 'D', 'F', 'E♭', 'F♯', 'G♭']);
  });
  it('G: F♯4–C6, D: C♯4–G5, counts match the fingering table', () => {
    const g = keyFacts(song, 7, SOPRANO);
    expect([g.name, g.range, g.top]).toEqual(['G major', 'F♯4–C6', 84]);
    const d = keyFacts(song, 2, SOPRANO);
    expect([d.name, d.range]).toEqual(['D major', 'C♯4–G5']);
    for (const [k, f] of [[7, g], [2, d], [0, keyFacts(song, 0, SOPRANO)]] as const) {
      const want = MIDIS.filter((m) => fingeringFor(m + k, SOPRANO)?.thumb === 0.5).length;
      expect(f.halfThumb, `shift ${k}`).toBe(want);
    }
    expect(g.halfThumb + d.halfThumb).toBeGreaterThan(0);
  });
  it('one entry per playable key', () => {
    expect(playableKeys(song, SOPRANO)).toContain(7);
    expect(keyFacts(song, 7, INSTRUMENTS.alto).range).not.toBe('');
  });
  it('says minor when the song ends on the relative minor tonic', () => {
    const vol = LIBRARY.find((x) => x.id === 'vysjnij-volotjok') as Song;
    const jb = LIBRARY.find((x) => x.id === 'jingle-bells') as Song;
    expect(keyFacts(vol, 0, SOPRANO).name).toBe('E minor');
    expect(keyFacts(jb, 0, SOPRANO).name).toBe('G major');
  });
});
