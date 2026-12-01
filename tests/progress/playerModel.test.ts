import { describe, expect, it } from 'vitest';
import { renderAs, optsFor } from '../helpers/playerModel';
import { renderPerformance } from '../helpers/virtualPlayer';
import { parseMelody } from '../../src/song/notation';
import type { Song } from '../../src/song/types';

const song: Song = { id: 't', title: 't', bpm: 80, notes: parseMelody('G4:1 C5:1 B4:1 C5:1'), timeSig: [4, 4], pickupBeats: 0, keySig: 0, source: 'library', createdAt: 0 };

describe('renderAs', () => {
  it('a player who knows everything the song requires renders the plain performance', () => {
    const all = renderAs({ knows: ['N1', 'N2', 'R1'] }, song, 1);
    const plain = renderPerformance(song, { seed: 1 });
    expect(all.length).toBe(plain.length);
    expect(all.every((v, i) => v === plain[i])).toBe(true);
  });
  it('a node the song requires and the player lacks is removed; a node the song does not need is left alone', () => {
    expect(optsFor({ knows: ['N1', 'R1'] }, song).wrongAt).toEqual({ 1: 71, 3: 71 }); // C5 played as B4
    expect(optsFor({ knows: ['N2', 'R1'] }, song).wrongAt).toEqual({ 2: 69 }); // B played as A
    expect(optsFor({ knows: ['N1', 'N2'] }, song).shiftMs).toEqual({ 0: 150, 1: 150, 2: 150, 3: 150 });
    expect(optsFor({ knows: ['N1', 'N2', 'R1', 'N6'] }, song).squeakAt).toBeUndefined();
  });
});
