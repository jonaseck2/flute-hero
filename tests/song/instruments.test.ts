import { describe, expect, it } from 'vitest';
import { LIBRARY } from '../../src/library/songs';
import { BAROQUE, ALTO } from '../../src/song/fingering';
import { applyShift, fitOctaves, fitSong, foldIntoStoreRange, INSTRUMENTS, SOPRANO } from '../../src/song/instruments';
import { makeDrill, type WeaknessInput } from '../../src/game/drills';
import { isValidSong } from '../../src/song/validate';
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

describe('song drills use the source song shift', () => {
  const insts = [INSTRUMENTS.alto, INSTRUMENTS.tenor];
  it('every drill of every library song gets the shift of its source song', () => {
    let drills = 0;
    let ownFitDiffers = 0;
    for (const inst of insts) {
      for (const src of LIBRARY) {
        const want = fitSong(src, inst).shift;
        const ws: WeaknessInput[] = [{ kind: 'rhythm', noteBeats: 1 }, { kind: 'rhythm', noteBeats: 0.5 }];
        const mids = [...new Set(src.notes.map((n) => n.midi))];
        for (const m of mids) {
          ws.push({ kind: 'note', midi: m }, { kind: 'tonguing', midi: m });
        }
        for (let i = 0; i + 1 < src.notes.length; i++) ws.push({ kind: 'transition', from: src.notes[i]!.midi, to: src.notes[i + 1]!.midi });
        for (const w of ws) {
          const d = makeDrill(w, src);
          if (!d.song) continue;
          drills++;
          const f = { song: applyShift(d.song, want), shift: fitSong(src, inst).shift };
          expect(f.shift, `${inst.id} ${d.title} of ${src.id}`).toBe(want);
          expect(f.song.notes.map((n) => n.midi)).toEqual(d.song.notes.map((n) => n.midi + want));
          if (fitSong(d.song, inst).shift !== want) ownFitDiffers++;
        }
      }
    }
    expect(drills).toBeGreaterThan(500);
    expect(ownFitDiffers).toBeGreaterThan(0); // the old behaviour would have disagreed
  });
});

describe('foldIntoStoreRange', () => {
  it.each([[[65, 67, 69, 72, 87]], [[69, 72, 76, 88]], [[70, 89]], [[60, 62, 64]], [[50, 95]]])('%j ends valid', (midis) => {
    const out = foldIntoStoreRange(song(midis));
    expect(isValidSong(out)).toBe(true);
    expect(out.notes.every((n) => n.midi >= 60 && n.midi <= 86)).toBe(true);
  });
  it('leaves an in-range song untouched', () => {
    const s = song([60, 72, 86]);
    expect(foldIntoStoreRange(s)).toBe(s);
  });
});

describe('fitOctaves', () => {
  it('moves an alto only by whole octaves, never by 7 or -5', () => {
    const r = fitOctaves(song([60, 61, 62, 63, 64]), INSTRUMENTS.alto);
    expect(r.shift).toBe(12);
    expect(r.song.notes.map((n) => n.midi)).toEqual([72, 73, 74, 75, 76]);
  });
  it('keeps the key: shift is a multiple of 12 and keySig is unchanged', () => {
    const r = fitOctaves(song([60, 62], 2), INSTRUMENTS.alto);
    expect(r.shift % 12).toBe(0);
    expect(r.song.keySig).toBe(2);
  });
  it('where fitSong picks 7, fitOctaves stays in the key at 0', () => {
    expect(fitSong(song([58, 84]), INSTRUMENTS.alto).shift).toBe(7);
    expect(fitOctaves(song([58, 84]), INSTRUMENTS.alto).shift).toBe(0);
  });
});
