import { describe, expect, it } from 'vitest';
import type { TrackEvent } from '../../src/audio/tracker';
import type { ToneSample } from '../../src/game/tone';
import { LIBRARY } from '../../src/library/songs';
import { excerpt, heardNotes, place, rangeOf, sightRates, sightSong, type PlacementResult } from '../../src/progress/placement';
import { nodesOfNote } from '../../src/progress/evidence';
import type { NoteStat } from '../../src/game/weakness';
import { stationOf } from '../../src/progress/stations';
import { parseMelody } from '../../src/song/notation';
import type { Song } from '../../src/song/types';

const tone = (squeak = false): ToneSample => ({ midi: 0, cents: 0, wobble: 0, clarity: 1, attack: 1, squeak });
const on = (midi: number, t: number): TrackEvent => ({ type: 'onset', t, midi });
const rel = (t: number): TrackEvent => ({ type: 'release', t });
const mk = (src: string): Song => ({ id: 't', title: 't', bpm: 80, notes: parseMelody(src), timeSig: [4, 4], pickupBeats: 0, keySig: 0, source: 'library', createdAt: 0 });
const none: PlacementResult = { range: null, echo: [], heard: [], sight: null };

describe('rangeOf', () => {
  it('skips a squeaky extreme and a note held under 300 ms', () => {
    // 60 squeaks, 62 and 67 held 1 s, 79 held 0.2 s, 76 held 0.8 s, 84 squeaks
    const tones = [tone(true), tone(), tone(), tone(), tone(), tone(true)];
    const e2 = [on(60, 0), on(62, 1), on(67, 2), on(79, 3), on(76, 3.2), on(84, 4), rel(4.6)];
    expect(rangeOf(e2, tones)).toEqual({ low: 62, high: 76 });
  });
  it('drops a last note with no later event and returns null when nothing counts', () => {
    expect(rangeOf([on(67, 0), on(69, 1)], [tone(), tone()])).toEqual({ low: 67, high: 67 });
    expect(rangeOf([], [])).toBeNull();
    expect(rangeOf([on(67, 0), rel(0.2)], [tone()])).toBeNull();
  });
});

describe('heardNotes', () => {
  it('lists pitches heard at least 3 times', () => {
    expect(heardNotes(mk('G4:1 A4:1 G4:1 A4:1 G4:1 B4:1'))).toEqual([67]);
    expect(heardNotes(mk('G4:1 A4:1 G4:1 A4:1 G4:1 A4:1'))).toEqual([67, 69]);
  });
});

describe('sightRates', () => {
  // oh-susanna's excerpt: one note carries R1 and R7 (a whole beat starting off the beat), the first carries R3 and R5
  // (a sixteenth pickup). A player who does not know syncopation or sixteenths plays them late. That lateness is
  // charged to the most advanced node on the note (R7 station 13, R5 station 10), not to R1 or R3.
  it('a late note is charged to its most advanced rhythm node only', () => {
    const ex = excerpt(LIBRARY.find((s) => s.id === 'oh-susanna')!);
    const late = ex.notes.findIndex((_, i) => nodesOfNote(ex, i).includes('R7'));
    expect(nodesOfNote(ex, late)).toContain('R1');
    const stats: NoteStat[] = ex.notes.map((n, i) => ({
      midi: n.midi, prevMidi: null, grade: i === late || i === 0 ? 'good' : 'perfect', cents: 0, wobble: 0, clean: true,
      dtMs: i === late || i === 0 ? 400 : 10, beats: n.beats, firstTry: true,
    }));
    expect(nodesOfNote(ex, 0)).toEqual(expect.arrayContaining(['R3', 'R5']));
    const r = sightRates(stats, 'oh-susanna')!;
    expect(r.nodes!.R7!.onTime).toBe(0);
    expect(r.nodes!.R1!.onTime).toBe(1);
    // R3's only note is charged to R5: R3 has no timing of its own, so the overall share stands
    expect(r.nodes!.R3!.onTime).toBe(r.onTimeRate);
    expect(r.nodes!.R5!.onTime).toBeLessThan(1);
  });
  it('an on-time note counts for every rhythm node it carries', () => {
    const ex = excerpt(LIBRARY.find((s) => s.id === 'oh-susanna')!);
    const stats: NoteStat[] = ex.notes.map((n) => ({
      midi: n.midi, prevMidi: null, grade: 'perfect', cents: 0, wobble: 0, clean: true, dtMs: 10, beats: n.beats, firstTry: true,
    }));
    const r = sightRates(stats, 'oh-susanna')!;
    expect(r.nodes!.R7!.onTime).toBe(1);
    expect(r.nodes!.R1!.onTime).toBe(1);
  });
});

describe('place', () => {
  it('range credits the diatonic nodes inside it and none of the chromatic ones', () => {
    const { credited } = place({ ...none, range: { low: 62, high: 76 } });
    expect(credited.sort()).toEqual(['N1', 'N11', 'N2', 'N3', 'N4', 'N5']);
    expect(place({ ...none, range: { low: 60, high: 86 } }).credited).toEqual(expect.arrayContaining(['N6', 'N12', 'N13']));
    expect(place({ ...none, range: { low: 60, high: 86 } }).credited).not.toContain('N7');
  });
  it('a passed echo item credits its note nodes, a missed one nothing', () => {
    expect(place({ ...none, echo: [{ rung: 2, ok: true }, { rung: 6, ok: false }, { rung: 4, ok: true }] }).credited).toEqual(['N7']);
  });
  it('heard pitches credit their note nodes', () => {
    expect(place({ ...none, heard: [66, 70, 69] }).credited.sort()).toEqual(['N1', 'N7', 'N9']);
  });
  it('a passed sight-read credits the requirements and E2; the station is the song station + 1', () => {
    const song = LIBRARY.find((s) => s.id === 'jingle-bells')!;
    const pass = place({ ...none, sight: { songId: song.id, hitRate: 0.9, onTimeRate: 0.88 } });
    expect(pass.credited).toEqual(expect.arrayContaining(['N1', 'N2', 'N3', 'R1', 'E2']));
    expect(pass.station).toBe(stationOf(song) + 1);
  });
  it('a node whose own notes are late is not credited even when the excerpt passes overall', () => {
    const song = LIBRARY.find((s) => s.id === 'var-tupp-ar-dod')!;
    const nodes = { R5: { hit: 1, onTime: 0.5 }, R2: { hit: 1, onTime: 0.9 }, N1: { hit: 0.9, onTime: 0.5 }, R1: { hit: 1, onTime: 1 } };
    const r = place({ ...none, sight: { songId: song.id, hitRate: 0.95, onTimeRate: 0.9, nodes } });
    expect(r.credited).not.toContain('R5');
    expect(r.credited).toEqual(expect.arrayContaining(['R2', 'R1', 'N1', 'E2']));
    expect(r.station).toBeLessThan(stationOf(song) + 1);
    // a pitch node is judged on its own hits, not its timing
    const pitch = place({ ...none, sight: { songId: song.id, hitRate: 0.95, onTimeRate: 0.9, nodes: { N1: { hit: 0.5, onTime: 1 } } } });
    expect(pitch.credited).not.toContain('N1');
  });
  it('a failed sight-read (hits or timing under 85 %) credits nothing from it and keeps the song station', () => {
    const song = LIBRARY.find((s) => s.id === 'jingle-bells')!;
    for (const sight of [{ songId: song.id, hitRate: 0.84, onTimeRate: 0.95 }, { songId: song.id, hitRate: 0.95, onTimeRate: 0.84 }]) {
      const r = place({ ...none, sight });
      expect(r.credited).toEqual([]);
      expect(r.station).toBe(stationOf(song));
    }
  });
  it('skipped steps give no credit and the station follows the credited nodes', () => {
    expect(place(none)).toEqual({ credited: [], station: 1 });
  });
});

describe('sightSong', () => {
  it('is the highest-station library song whose note nodes are all credited', () => {
    const s = sightSong(['N1', 'N2', 'N3', 'N11', 'N4', 'N5', 'N7']);
    expect(stationOf(LIBRARY.find((l) => l.id === s.id)!)).toBe(10);
    expect(sightSong(['N1']).id).toBe('au-clair-de-la-lune');
  });
  it('falls back to a station exercise when no library song fits, and reads at most 32 beats', () => {
    expect(sightSong([]).id).toBe('ex-1-1');
    const long = sightSong(['N1', 'N2', 'N3', 'N11', 'N4', 'N5', 'N7']);
    expect(Math.max(...long.notes.map((n) => n.beat + n.beats))).toBeLessThanOrEqual(32);
  });
});
