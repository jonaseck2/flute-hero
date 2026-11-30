import { describe, expect, it } from 'vitest';
import { makeDrill, type WeaknessInput } from '../../src/game/drills';
import { LIBRARY } from '../../src/library/songs';
import { isValidSong } from '../../src/song/validate';
import type { Song } from '../../src/song/types';
import type { TrackEvent } from '../../src/audio/tracker';
import { renderPerformance } from '../helpers/virtualPlayer';
import { runOffline, trackOffline } from '../helpers/offline';

const src = LIBRARY.find((s) => s.id === 'jingle-bells') ?? LIBRARY[0]!;
const [n0, n1] = [src.notes[0]!.midi, src.notes[3]!.midi];
const cases: WeaknessInput[] = [
  { kind: 'note', midi: n0 },
  { kind: 'transition', from: n0, to: n1 },
  { kind: 'tonguing', midi: n0 },
  { kind: 'rhythm', beats: 8 },
  { kind: 'air', midi: n0, airDir: 'sharp' },
];
const dur = (s: Song): number => {
  const last = s.notes[s.notes.length - 1]!;
  return ((last.beat + last.beats) * 60) / s.bpm;
};

describe('drills', () => {
  for (const w of cases) {
    it(`${w.kind}: valid, 20-40 s, on the lattice`, () => {
      const d = makeDrill(w, src);
      expect(d.kind).toBe(w.kind);
      expect(d.title.length).toBeGreaterThan(0);
      if (w.kind === 'air') {
        expect(d.song).toBeNull();
        expect(d.air).toEqual({ midi: n0, holdS: 4, bandCents: 15 });
        return;
      }
      const s = d.song!;
      expect(isValidSong(s)).toBe(true);
      expect(dur(s)).toBeGreaterThanOrEqual(20);
      expect(dur(s)).toBeLessThanOrEqual(40);
      for (const n of s.notes) {
        expect(n.midi).toBeGreaterThanOrEqual(60);
        expect(n.midi).toBeLessThanOrEqual(86);
        expect(Math.abs(n.beat * 12 - Math.round(n.beat * 12))).toBeLessThan(1e-9);
        expect(Math.abs(n.beats * 12 - Math.round(n.beats * 12))).toBeLessThan(1e-9);
      }
    });
  }

  it('titles', () => {
    expect(makeDrill({ kind: 'air', midi: 62 }, src).title).toBe('Long tone: D');
    expect(makeDrill({ kind: 'tonguing', midi: 69 }, src).title).toBe('Tonguing: A');
    expect(makeDrill({ kind: 'transition', from: 67, to: 66 }, { ...src, keySig: 1 }).title).toBe('G → F♯');
    expect(makeDrill({ kind: 'rhythm', beats: 16 }, src).title).toBe('Rhythm: bar 5');
  });

  it('stays in 20-40 s at slow and fast tempos', () => {
    for (const bpm of [40, 60, 120, 200]) {
      for (const w of cases.filter((c) => c.kind !== 'air')) {
        const s = makeDrill(w, { ...src, bpm }).song!;
        expect(dur(s)).toBeGreaterThanOrEqual(20);
        expect(dur(s)).toBeLessThanOrEqual(40);
      }
    }
  });

  // Closed loop: the detector must follow every drill note, one onset each.
  for (const w of cases.filter((c) => c.kind !== 'air')) {
    it(`${w.kind}: onsets match the drill notes 1:1`, () => {
      const s = makeDrill(w, src).song!;
      const audio = renderPerformance(s);
      const onsets = trackOffline(runOffline(audio, 48000)).filter(
        (e): e is Extract<TrackEvent, { type: 'onset' }> => e.type === 'onset',
      );
      const want = [...s.notes].sort((a, b) => a.beat - b.beat).map((n) => n.midi);
      expect(onsets.map((o) => o.midi)).toEqual(want);
    }, 60000);
  }
});
