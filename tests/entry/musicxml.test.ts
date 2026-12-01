import { describe, expect, it } from 'vitest';
import { LIBRARY } from '../../src/library/songs';
import { parseMusicXml } from '../../src/entry/musicxml';
import { toImportedSong } from '../../src/entry/importSong';
import { isValidSong } from '../../src/song/validate';
import { writeMusicXml } from '../helpers/writeMusicXml';
import { expectSameSong } from './roundTrip';

describe('parseMusicXml round trip (closed loop)', () => {
  it.each(LIBRARY.map((s) => [s.id, s] as const))('%s imports back unchanged', (_id, song) => {
    const lines = parseMusicXml(writeMusicXml(song));
    expect(lines).toHaveLength(1);
    expect(lines[0]!.noteCount).toBe(song.notes.length);
    const got = toImportedSong(lines[0]!, song.title, 'musicxml');
    expectSameSong(got, song);
    expect(got?.origin).toBe('musicxml');
    expect(isValidSong(got)).toBe(true);
  });
});

const score = (measures: string, attrs = '<divisions>2</divisions><time><beats>4</beats><beat-type>4</beat-type></time>'): string =>
  `<?xml version="1.0"?><score-partwise><part-list><score-part id="P1"><part-name>Melody &amp; bass</part-name></score-part></part-list>` +
  `<part id="P1"><measure number="1"><attributes>${attrs}</attributes>${measures}</measure></part></score-partwise>`;
const n = (step: string, oct: number, dur: number, extra = '', alter = 0): string =>
  `<note>${extra.includes('<chord/>') ? '<chord/>' : ''}<pitch><step>${step}</step>${alter ? `<alter>${alter}</alter>` : ''}<octave>${oct}</octave></pitch><duration>${dur}</duration>${extra.replace('<chord/>', '')}</note>`;

describe('parseMusicXml', () => {
  it('keeps the top note of a chord, splits voices, honours backup and forward', () => {
    const xml = score(
      n('C', 5, 2, '<voice>1</voice>') + n('E', 5, 2, '<chord/><voice>1</voice>') + n('A', 4, 2, '<chord/><voice>1</voice>') +
      n('D', 5, 2, '<voice>1</voice>') + '<forward><duration>4</duration></forward>' +
      '<backup><duration>8</duration></backup>' + n('C', 4, 4, '<voice>2</voice>') + n('G', 4, 4, '<voice>2</voice>'),
    );
    const lines = parseMusicXml(xml);
    expect(lines).toHaveLength(2);
    expect(lines[0]!.label).toBe('Melody & bass');
    expect(lines[0]!.notes).toEqual([{ midi: 76, startQ: 0, lenQ: 1 }, { midi: 74, startQ: 1, lenQ: 1 }]);
    expect(lines[1]!.label).toBe('Melody & bass · voice 2');
    expect(lines[1]!.notes).toEqual([{ midi: 60, startQ: 0, lenQ: 2 }, { midi: 67, startQ: 2, lenQ: 2 }]);
    expect(lines[0]!.bpm).toBe(100);
  });

  it('merges tied notes and reads alter', () => {
    const xml = score(n('F', 5, 4, '<tie type="start"/>', 1) + n('F', 5, 2, '<tie type="stop"/>', 1) + '<note><rest/><duration>2</duration></note>');
    expect(parseMusicXml(xml)[0]!.notes).toEqual([{ midi: 78, startQ: 0, lenQ: 3 }]);
  });

  it('returns [] for a corrupt file without throwing', () => {
    expect(parseMusicXml('')).toEqual([]);
    expect(parseMusicXml('not xml at all')).toEqual([]);
    expect(parseMusicXml('<score-partwise><part id="P1"><measure><note><pitch><step>Q')).toEqual([]);
    expect(parseMusicXml(score(n('C', 5, Number.NaN)))).toEqual([]);
  });
});

describe('parseMusicXml hostile input', () => {
  const doc = (notes: string) =>
    `<score-partwise><part-list><score-part id="P1"><part-name>x</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions></attributes>${notes}</measure></part></score-partwise>`;

  it('imports 100000 tied notes in under a second', () => {
    const one = (tie: string) => `<note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration>${tie}</note>`;
    const pair = one('<tie type="start"/>') + one('<tie type="stop"/>');
    const t = performance.now();
    const lines = parseMusicXml(doc(pair.repeat(50_000)));
    expect(performance.now() - t).toBeLessThan(1000);
    expect(lines[0]!.noteCount).toBe(50_000);
    expect(lines[0]!.notes[0]!.lenQ).toBe(2);
  });

  it('gives [] for a prototype-name step instead of reading Object.prototype', () => {
    expect(parseMusicXml(doc('<note><pitch><step>constructor</step><octave>4</octave></pitch><duration>1</duration></note>'))).toEqual([]);
  });
});
