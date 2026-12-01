import { describe, expect, it } from 'vitest';
import { LIBRARY } from '../../src/library/songs';
import { parseMidi } from '../../src/entry/midi';
import { toImportedSong } from '../../src/entry/importSong';
import { isValidSong } from '../../src/song/validate';
import { writeMidi, writeSmf, pickupOffset } from '../helpers/writeMidi';
import { expectSameSong } from './roundTrip';

describe('parseMidi round trip (closed loop)', () => {
  it.each(LIBRARY.map((s) => [s.id, s] as const))('%s imports back unchanged', (_id, song) => {
    const lines = parseMidi(writeMidi(song));
    expect(lines).toHaveLength(1);
    const line = lines[0]!;
    expect(line.label).toBe(song.title);
    expect(line.noteCount).toBe(song.notes.length);
    const got = toImportedSong(line, song.title, 'midi');
    expectSameSong(got, song);
    expect(got?.source).toBe('recorded');
    expect(got?.origin).toBe('midi');
    expect(isValidSong(got)).toBe(true);
  });
});

describe('parseMidi', () => {
  const tpq = 480;
  const base = { tpq, bpm: 90, timeSig: [4, 4] as [4, 4], keySig: 0 };

  it('keeps the top line of a 3-voice chord track', () => {
    const chords = [[60, 64, 67], [62, 65, 69], [64, 67, 72], [60, 64, 67]];
    const notes = chords.flatMap((c, i) => c.map((midi) => ({ midi, start: i * tpq, len: tpq })));
    const [line] = parseMidi(writeSmf({ ...base, tracks: [{ name: 'Chords', notes }] }));
    expect(line?.notes.map((n) => n.midi)).toEqual([67, 69, 72, 67]);
    expect(line?.noteCount).toBe(4);
  });

  it('reads format 0 with one line per channel', () => {
    const a = [0, 1, 2].map((i) => ({ midi: 72 + i, start: i * tpq, len: tpq }));
    const b = [0, 1].map((i) => ({ midi: 60 + i, start: i * tpq * 2, len: tpq * 2 }));
    const lines = parseMidi(writeSmf({ ...base, format: 0, tracks: [{ channel: 0, notes: a }, { channel: 3, notes: b }] }));
    expect(lines.map((l) => l.noteCount)).toEqual([3, 2]);
    expect(lines[0]?.bpm).toBeCloseTo(90, 3);
  });

  it('shifts notes one octave below the range up 12', () => {
    const song = LIBRARY[0]!;
    const low = { ...song, notes: song.notes.map((n) => ({ ...n, midi: n.midi - 12 })) };
    const got = toImportedSong(parseMidi(writeMidi(low))[0]!, song.title, 'midi');
    expectSameSong(got, song);
  });

  it('snaps ticks 1/48 beat off the lattice to the nearest 1/12', () => {
    const song = LIBRARY.find((s) => s.pickupBeats > 0)!;
    const off = pickupOffset(song);
    const jitter = tpq / 48;
    // Every start and every end tick sits 1/48 beat off its lattice point.
    const notes = song.notes.map((n, i) => {
      const start = Math.round((n.beat + off) * tpq) + (i % 2 ? jitter : -jitter);
      const end = Math.round((n.beat + n.beats + off) * tpq) - jitter;
      return { midi: n.midi, start, len: end - start };
    });
    const smf = writeSmf({ tpq, bpm: song.bpm, timeSig: song.timeSig, keySig: song.keySig, tracks: [{ notes }] });
    expectSameSong(toImportedSong(parseMidi(smf)[0]!, song.title, 'midi'), song);
  });

  it('returns [] for a corrupt file without throwing', () => {
    const good = writeMidi(LIBRARY[0]!);
    expect(parseMidi(new Uint8Array())).toEqual([]);
    expect(parseMidi(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9]))).toEqual([]);
    expect(parseMidi(good.slice(0, 30))).toEqual([]);
    const garbled = good.slice();
    garbled.fill(0xff, 22, 60);
    expect(() => parseMidi(garbled)).not.toThrow();
  });

  it('keeps intact tracks when a later track is truncated', () => {
    const a = [{ midi: 60, start: 0, len: tpq }, { midi: 62, start: tpq, len: tpq }];
    const b = [{ midi: 64, start: 0, len: tpq }, { midi: 65, start: tpq, len: tpq }];
    const smf = writeSmf({ ...base, tracks: [{ notes: a }, { notes: b }] });
    expect(parseMidi(smf)).toHaveLength(2);
    const cut = parseMidi(smf.slice(0, smf.length - 6));
    expect(cut).toHaveLength(1);
    expect(cut[0]!.noteCount).toBe(2);
  });

  it('gives null when the line cannot fit the range by octaves', () => {
    const notes = [{ midi: 40, start: 0, len: tpq }, { midi: 90, start: tpq, len: tpq }];
    expect(toImportedSong(parseMidi(writeSmf({ ...base, tracks: [{ notes }] }))[0]!, 'x', 'midi')).toBeNull();
  });
});
