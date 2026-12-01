import { describe, expect, it } from 'vitest';
import { LIBRARY } from '../../src/library/songs';
import { BAROQUE, ALTO } from '../../src/song/fingering';
import { fitSong, INSTRUMENTS, SOPRANO } from '../../src/song/instruments';
import type { Song } from '../../src/song/types';

const song = (midis: number[], keySig = 0): Song => ({
  id: 't',
  title: 't',
  bpm: 100,
  notes: midis.map((midi, i) => ({ midi, beat: i, beats: 1 })),
  timeSig: [4, 4],
  pickupBeats: 0,
  keySig,
  source: 'recorded',
  createdAt: 0,
});

describe('instrument records', () => {
  it('match the plan constants', () => {
    expect(SOPRANO).toBe(INSTRUMENTS.soprano);
    expect(INSTRUMENTS.soprano).toMatchObject({ fmin: 400, fmax: 2600, writtenOffset: -12, range: [60, 86], shifts: [0, 12, -12] });
    expect(INSTRUMENTS.alto).toMatchObject({ fmin: 330, fmax: 1700, writtenOffset: 0, range: [65, 91], shifts: [0, 12, -12, 7, -5] });
    expect(INSTRUMENTS.tenor).toMatchObject({ fmin: 240, fmax: 1250, writtenOffset: 0, range: [60, 86], shifts: [0, 12, -12] });
  });
  it('tenor uses the soprano table', () => {
    expect(INSTRUMENTS.tenor.fingering).toBe(BAROQUE);
    expect(INSTRUMENTS.alto.fingering).toBe(ALTO);
  });
});

describe('fitSong', () => {
  it('fitSong keeps a soprano song', () => {
    for (const s of LIBRARY) expect(fitSong(s, INSTRUMENTS.soprano).shift, s.id).toBe(0);
  });
  it('fitSong never moves tenor', () => {
    for (const s of LIBRARY) expect(fitSong(s, INSTRUMENTS.tenor).shift, s.id).toBe(0);
  });
  it('alto: C4-C5 song moves up an octave', () => {
    const r = fitSong(song([60, 64, 67, 72]), INSTRUMENTS.alto);
    expect(r.shift).toBe(12);
    expect(r.song.notes.map((n) => n.midi)).toEqual([72, 76, 79, 84]);
    expect(r.song.keySig).toBe(0);
  });
  it('alto: in-range song stays', () => {
    const s = song([65, 70, 86]);
    const r = fitSong(s, INSTRUMENTS.alto);
    expect(r.shift).toBe(0);
    expect(r.song.notes).toEqual(s.notes);
  });
  it('alto: fifth when no octave fits', () => {
    const r = fitSong(song([62, 82]), INSTRUMENTS.alto);
    expect(r.shift).toBe(7);
    expect(r.song.notes.map((n) => n.midi)).toEqual([69, 89]);
    expect(r.song.keySig).toBe(1);
  });
  it('keySig wraps 7 to -5 (6 sharps plus one)', () => {
    const r = fitSong(song([62, 82], 6), INSTRUMENTS.alto);
    expect(r.shift).toBe(7);
    expect(r.song.keySig).toBe(-5);
  });
  it('fitSong does not mutate its input', () => {
    const s = song([60, 64, 67, 72]);
    const copy = JSON.parse(JSON.stringify(s));
    const r = fitSong(s, INSTRUMENTS.alto);
    expect(s).toEqual(copy);
    expect(r.song).not.toBe(s);
  });
});
