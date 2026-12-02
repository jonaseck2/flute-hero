import { describe, expect, it } from 'vitest';
import { scanStaves, scanToLine, scanToSong, type ScanToken } from '../../src/scan2/toSong';

const on = (staff: number, ...toks: string[]): ScanToken[] => toks.map((tok) => ({ staff, tok }));

describe('scan tokens to a song', () => {
  it('reads 3/4 with a one-beat pickup: the first full bar starts at beat 1', () => {
    const toks = [
      ...on(0, 'n67_quarter', 'bar', 'n72_half', 'n72_quarter', 'bar', 'n74_quarter', 'n76_half', 'bar'),
      ...on(1, 'n72_half.', 'bar'),
    ];
    const line = scanToLine(toks, new Set([0, 1]));
    expect(line.timeSig).toEqual([3, 4]);
    expect(line.notes.map((n) => n.startQ)).toEqual([2, 3, 5, 6, 7, 9]);
    const song = scanToSong(toks, new Set([0, 1]), 'T')!;
    expect(song.pickupBeats).toBe(1);
    expect(song.origin).toBe('scan');
    expect(song.notes.map((n) => n.beat)).toEqual([0, 1, 3, 4, 5, 7]);
  });
  it('a rest moves the notes after it', () => {
    const line = scanToLine(on(0, 'n72_quarter', 'r_quarter', 'n74_half', 'bar', 'n76_whole', 'bar'), new Set([0]));
    expect(line.notes.map((n) => [n.midi, n.startQ, n.lenQ])).toEqual([[72, 0, 1], [74, 2, 2], [76, 4, 4]]);
    expect(line.timeSig).toEqual([4, 4]);
  });
  it('a dropped staff drops its notes and its time', () => {
    const toks = [...on(0, 'n72_whole', 'bar'), ...on(1, 'n60_whole', 'bar'), ...on(2, 'n74_whole', 'bar')];
    expect(scanStaves(toks)).toEqual([{ staff: 0, notes: 1 }, { staff: 1, notes: 1 }, { staff: 2, notes: 1 }]);
    expect(scanToLine(toks, new Set([0, 2])).notes.map((n) => [n.midi, n.startQ])).toEqual([[72, 0], [74, 4]]);
    expect(scanToSong(toks, new Set(), 'T')).toBeNull();
  });
  it('a staff end and the next staff start make one bar line, not an empty bar', () => {
    const toks = [...on(0, 'n72_half', 'n72_half', 'bar'), ...on(1, 'bar', 'n74_half', 'n74_half', 'bar')];
    const line = scanToLine(toks, new Set([0, 1]));
    expect(line.timeSig).toEqual([4, 4]);
    expect(line.notes.map((n) => n.startQ)).toEqual([0, 2, 4, 6]);
  });
});
