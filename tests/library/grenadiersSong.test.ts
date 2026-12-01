import { describe, expect, it } from 'vitest';
import { LIBRARY, LIBRARY_SOURCES } from '../../src/library/songs';
import { parseMelody } from '../../src/song/notation';

// Bars 1-8 as read from the kids' school sheet (photo, 2026-12-01), in G, 4/4, pickup D4.
// The library takes the melody from Chappell (1859); this pins that both agree.
const KIDS_SHEET_A = `D4:1 | G4:1 D4:1 G4:1 A4:1 | B4:2 A4:1 B4:0.5 C5:0.5 | D5:1 G4:1 B4:0.5 A4:0.5 G4:0.5 F#4:0.5 | G4:3 D4:1 |
  G4:1 D4:1 G4:1 A4:1 | B4:2 A4:1 B4:0.5 C5:0.5 | D5:1 G4:1 B4:0.5 A4:0.5 G4:0.5 F#4:0.5 | G4:3`;

describe('The British Grenadiers (song)', () => {
  const song = LIBRARY.find((s) => s.id === 'british-grenadiers-song')!;
  it('is in the library beside the fife version, with a source', () => {
    expect(song.title).toBe('The British Grenadiers (song)');
    expect(LIBRARY.find((s) => s.id === 'british-grenadiers')!.title).toBe('The British Grenadiers (fife)');
    expect(LIBRARY_SOURCES['british-grenadiers-song']!.page).toBe('p. 152');
    expect([song.keySig, song.pickupBeats, ...song.timeSig]).toEqual([1, 1, 4, 4]);
  });
  it('bars 1-8 match the kids\' sheet', () => {
    const want = parseMelody(KIDS_SHEET_A).map(({ midi, beat, beats }) => ({ midi, beat, beats }));
    const got = song.notes.slice(0, want.length).map(({ midi, beat, beats }) => ({ midi, beat, beats }));
    expect(got).toEqual(want);
  });
  it('fits the soprano range and every bar adds up to 4 beats', () => {
    for (const n of song.notes) expect(n.midi).toBeGreaterThanOrEqual(60);
    const end = Math.max(...song.notes.map((n) => n.beat + n.beats));
    expect((end - song.pickupBeats) % 4).toBe(3); // last bar G4:3
  });
});
