import { describe, expect, it } from 'vitest';
import { ALTO, BAROQUE, fingeringFor, type Fingering } from '../../src/song/fingering';
import { INSTRUMENTS } from '../../src/song/instruments';
import { fingeringSvg } from '../../src/ui/fingering';

describe('BAROQUE fingering table (written pitch, soprano)', () => {
  it('has every key 60..86 and nothing outside', () => {
    const keys = Object.keys(BAROQUE).map(Number).sort((a, b) => a - b);
    expect(keys).toEqual(Array.from({ length: 27 }, (_, i) => 60 + i));
  });

  it('C4 closes everything', () => {
    expect(BAROQUE[60]).toEqual({ thumb: 1, holes: [1, 1, 1, 1, 1, 1, 1] });
  });

  it('F4 uses the baroque fork', () => {
    expect(BAROQUE[65]).toEqual({ thumb: 1, holes: [1, 1, 1, 1, 0, 1, 1] });
  });

  it('F♯4 matches the teacher drawing on "300-årig Koral"', () => {
    expect(BAROQUE[66]).toEqual({ thumb: 1, holes: [1, 1, 1, 0, 1, 1, 0] });
  });

  it('G♯4 matches the teacher drawing on "Pavane"', () => {
    expect(BAROQUE[68]).toEqual({ thumb: 1, holes: [1, 1, 0, 1, 1, 1, 0] });
  });

  it('half-holes on the double holes for C♯4 and D♯4', () => {
    expect(BAROQUE[61]!.holes[6]).toBe(0.5);
    expect(BAROQUE[63]!.holes[5]).toBe(0.5);
  });

  it('half thumb from E5 (76) upward, not on C5 or D5', () => {
    for (let m = 76; m <= 86; m++) expect(BAROQUE[m]!.thumb, `midi ${m}`).toBe(0.5);
    expect(BAROQUE[72]!.thumb).toBe(1);
    expect(BAROQUE[74]!.thumb).toBe(0);
  });

  it('C♯6 differs from D6 only by the closed bell', () => {
    expect(BAROQUE[85]!.holes).toEqual(BAROQUE[86]!.holes);
    expect(BAROQUE[85]!.bellClosed).toBe(true);
    expect(BAROQUE[86]!.bellClosed).toBeUndefined();
  });

  it('fingeringFor returns null outside the range', () => {
    expect(fingeringFor(59)).toBeNull();
    expect(fingeringFor(87)).toBeNull();
    expect(fingeringFor(67)).toEqual({ thumb: 1, holes: [1, 1, 1, 0, 0, 0, 0] });
  });
});

describe('fingeringSvg', () => {
  const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

  it('draws thumb, five single holes and two double holes in currentColor only', () => {
    const svg = fingeringSvg(BAROQUE[60]!, 120);
    expect(count(svg, /class="hole[^"]*"/g)).toBe(1 + 5 + 4);
    expect(svg).toContain('currentColor');
    expect(svg).not.toMatch(/red|#f00|#ff0000|rgb\(255,\s*0/i);
  });

  it('marks closed, open and half holes', () => {
    const f = BAROQUE[61]!; // C♯4: thumb closed, 7 half (one of the pair)
    const svg = fingeringSvg(f, 120);
    expect(count(svg, /class="hole closed"/g)).toBe(1 + 5 + 2 + 1); // thumb, 1-5, 6 pair (2), big hole of 7
    expect(count(svg, /class="hole open"/g)).toBe(1); // small hole of 7
    const g = BAROQUE[76]!; // E5: half thumb
    expect(fingeringSvg(g, 120)).toContain('class="hole half"');
  });

  it('places the thumb left of hole 1', () => {
    const svg = fingeringSvg(BAROQUE[60]!, 120);
    const cx = (id: string) => Number(svg.match(new RegExp(`data-hole="${id}"[^>]*cx="([\\d.]+)"`))![1]);
    expect(cx('thumb')).toBeLessThan(cx('1'));
  });
});

const SPEC: Record<number, Fingering> = {
  65: { thumb: 1, holes: [1, 1, 1, 1, 1, 1, 1] },
  66: { thumb: 1, holes: [1, 1, 1, 1, 1, 1, 0.5] },
  67: { thumb: 1, holes: [1, 1, 1, 1, 1, 1, 0] },
  68: { thumb: 1, holes: [1, 1, 1, 1, 1, 0.5, 0] },
  69: { thumb: 1, holes: [1, 1, 1, 1, 1, 0, 0] },
  70: { thumb: 1, holes: [1, 1, 1, 1, 0, 1, 1] },
  71: { thumb: 1, holes: [1, 1, 1, 0, 1, 1, 0] },
  72: { thumb: 1, holes: [1, 1, 1, 0, 0, 0, 0] },
  73: { thumb: 1, holes: [1, 1, 0, 1, 1, 1, 0] },
  74: { thumb: 1, holes: [1, 1, 0, 0, 0, 0, 0] },
  75: { thumb: 1, holes: [1, 0, 1, 1, 0, 0, 0] },
  76: { thumb: 1, holes: [1, 0, 0, 0, 0, 0, 0] },
  77: { thumb: 1, holes: [0, 1, 0, 0, 0, 0, 0] },
  78: { thumb: 0, holes: [1, 1, 0, 0, 0, 0, 0] },
  79: { thumb: 0, holes: [0, 1, 0, 0, 0, 0, 0] },
  80: { thumb: 0, holes: [0, 1, 1, 1, 1, 1, 0] },
  81: { thumb: 0.5, holes: [1, 1, 1, 1, 1, 0, 0] },
  82: { thumb: 0.5, holes: [1, 1, 1, 1, 0, 1, 0] },
  83: { thumb: 0.5, holes: [1, 1, 1, 0, 1, 0, 0] },
  84: { thumb: 0.5, holes: [1, 1, 1, 0, 0, 0, 0] },
  85: { thumb: 0.5, holes: [1, 1, 0, 1, 0, 0, 0] },
  86: { thumb: 0.5, holes: [1, 1, 0, 0, 0, 0, 0] },
  87: { thumb: 0.5, holes: [1, 1, 0, 0, 1, 1, 0] },
  88: { thumb: 0.5, holes: [1, 1, 0, 1, 1, 0, 0] },
  89: { thumb: 0.5, holes: [1, 0, 0, 1, 1, 0, 0] },
  90: { thumb: 0.5, holes: [1, 0, 1, 1, 0, 1, 0], bellClosed: true },
  91: { thumb: 0.5, holes: [1, 0, 1, 1, 0, 1, 0] },
};

describe('ALTO fingering table (written pitch, F recorder)', () => {
  it('ALTO matches the spec table', () => {
    expect(Object.keys(ALTO)).toHaveLength(27);
    for (let m = 65; m <= 91; m++) expect(ALTO[m], String(m)).toEqual(SPEC[m]);
  });
  it('alto shapes mirror soprano a fourth lower', () => {
    for (let m = 65; m <= 91; m++) expect(ALTO[m], String(m)).toEqual(BAROQUE[m - 5]);
  });
  it('fingeringFor follows the instrument', () => {
    expect(fingeringFor(65, INSTRUMENTS.alto)).toEqual(SPEC[65]);
    expect(fingeringFor(60, INSTRUMENTS.alto)).toBeNull();
    expect(fingeringFor(60, INSTRUMENTS.tenor)).toEqual(BAROQUE[60]);
    expect(fingeringFor(65)).toEqual(BAROQUE[65]);
    expect(fingeringFor(91)).toBeNull();
  });
});
