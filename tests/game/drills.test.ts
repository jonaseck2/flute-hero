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
  { kind: 'rhythm', noteBeats: 2 },
  { kind: 'air', midi: n0, airDir: 'sharp' },
  { kind: 'dotted' },
  { kind: 'crisp', midi: n0 },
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
  });

  it('titles name the notes as the player reads them (shift)', () => {
    expect(makeDrill({ kind: 'tonguing', midi: 69 }, src, 2).title).toBe('Tonguing: B');
    expect(makeDrill({ kind: 'crisp', midi: 69 }, src, 2).title).toBe('Crisp: B');
    expect(makeDrill({ kind: 'note', midi: 67 }, { ...src, keySig: 0 }, -1).title).toBe('Note: F♯');
    expect(makeDrill({ kind: 'air', midi: 62 }, { ...src, keySig: 0 }, -2).title).toBe('Long tone: C');
  });

  it('rhythm picks the bar with most notes of that length, first on tie', () => {
    const song = (notes: Song['notes']): Song => ({ ...src, timeSig: [4, 4], pickupBeats: 0, notes });
    const q = (beat: number, beats = 1) => ({ midi: 67, beat, beats });
    // bar 1 (beats 4-7): one half note; bar 2 (beats 8-11): two half notes
    const s = song([q(0), q(1), q(2), q(3), q(4, 2), q(6), q(7), q(8, 2), q(10, 2)]);
    expect(makeDrill({ kind: 'rhythm', noteBeats: 2 }, s).title).toBe('Rhythm: bar 3');
    // tie: bars 2 and 3 hold one half note each -> first
    const t = song([q(0), q(1), q(2), q(3), q(4, 2), q(6), q(7), q(8, 2), q(10), q(11)]);
    expect(makeDrill({ kind: 'rhythm', noteBeats: 2 }, t).title).toBe('Rhythm: bar 2');
    // the weakness length is not a position: noteBeats 1 picks the bar with most quarters (bar 1)
    expect(makeDrill({ kind: 'rhythm', noteBeats: 1 }, s).title).toBe('Rhythm: bar 1');
  });

  it('keeps drill notes in 60-86 for a source at both range edges', () => {
    const edge: Song = { ...src, notes: [{ midi: 60, beat: 0, beats: 1 }, { midi: 86, beat: 1, beats: 1 }, { midi: 60, beat: 2, beats: 1 }, { midi: 86, beat: 3, beats: 1 }] };
    for (const w of cases.filter((c) => c.kind !== 'air')) {
      for (const n of makeDrill(w, edge).song!.notes) {
        expect(n.midi).toBeGreaterThanOrEqual(60);
        expect(n.midi).toBeLessThanOrEqual(86);
      }
    }
    for (const w of [{ kind: 'note', midi: 86 }, { kind: 'tonguing', midi: 60 }, { kind: 'transition', from: 60, to: 86 }] as WeaknessInput[]) {
      const s = makeDrill(w, edge).song!;
      expect(Math.min(...s.notes.map((n) => n.midi))).toBeGreaterThanOrEqual(60);
      expect(Math.max(...s.notes.map((n) => n.midi))).toBeLessThanOrEqual(86);
    }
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
