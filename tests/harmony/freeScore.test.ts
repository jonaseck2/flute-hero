import { describe, expect, it } from 'vitest';
import { freeScore, impliedChord } from '../../src/harmony/freeScore';
import { FreeSession, LADDER, ladderLanes, stepUnlocked, recordLadderRun } from '../../src/harmony/ladder';
import { harmonyParts } from '../../src/duet/harmony';
import { LIBRARY } from '../../src/library/songs';
import { createStore } from '../../src/storage/store';
import { SKILLS } from '../../src/progress/skills';
import { known } from '../../src/progress/evidence';
import type { Song } from '../../src/song/types';

describe('freeScore', () => {
  const m = 76;
  it.each([[3], [4], [7], [8], [9], [12], [24]])('%i semitones below the melody is a hit', (d) => {
    expect(freeScore(m, m - d, [])).toBe('hit');
  });
  it('a third, fifth or sixth above is a hit too', () => {
    expect(freeScore(70, 74, [])).toBe('hit');
    expect(freeScore(70, 77, [])).toBe('hit');
    expect(freeScore(70, 79, [])).toBe('hit');
  });
  it('signed interval: a fifth above is a hit, a fourth above is none, the melody an octave up is none even as a chord tone', () => {
    expect(freeScore(72, 79, [])).toBe('hit');
    expect(freeScore(72, 77, [])).toBe('none');
    expect(freeScore(72, 84, [])).toBe('none');
    expect(freeScore(72, 84, [0, 4, 7])).toBe('none');
    expect(freeScore(72, 60, [0, 4, 7])).toBe('hit');
  });
  it('the melody copied an octave up over a song scores under 10 % hits', () => {
    const melody = song('jingle-bells');
    const s = new FreeSession(melody, 1);
    const spb = 60 / melody.bpm;
    melody.notes.forEach((n) => {
      const o = n.beat * spb;
      const r = o + n.beats * spb * 0.9;
      s.onEvent({ type: 'onset', t: o, midi: n.midi + 12 }, o);
      s.onEvent({ type: 'release', t: r }, r);
    });
    const sum = s.summary(1000);
    expect(sum.hits / sum.total).toBeLessThan(0.1);
  });
  it('a semitone or tritone is a clash, never a hit', () => {
    for (const d of [1, 6, 11, 13]) expect(freeScore(m, m - d, [])).toBe('clash');
    expect(freeScore(m, m + 1, [])).toBe('clash');
  });
  it('the melody itself, a second and a fourth are none', () => {
    expect(freeScore(m, m, [])).toBe('none');
    expect(freeScore(m, m - 2, [])).toBe('none');
    expect(freeScore(m, m - 5, [])).toBe('none');
  });
  it('a chord tone of the implied chord scores even at a second', () => {
    expect(freeScore(m, m - 2, [(m - 2) % 12])).toBe('hit');
    expect(freeScore(m, m - 1, [(m - 1) % 12])).toBe('clash');
  });
});

describe('impliedChord', () => {
  const n = (midi: number, beat: number) => ({ midi, beat, beats: 1 });
  it('picks the triad that holds the strong-beat notes', () => {
    expect(impliedChord([n(72, 0), n(76, 1), n(79, 2), n(74, 2.5)]).sort((a, b) => a - b)).toEqual([0, 4, 7]);
    expect(impliedChord([n(69, 0), n(72, 1), n(76, 2)]).sort((a, b) => a - b)).toEqual([0, 4, 9].sort((a, b) => a - b));
  });
  it('an empty phrase gives C major', () => {
    expect(impliedChord([])).toEqual([0, 4, 7]);
  });
});

const song = (id: string): Song => LIBRARY.find((s) => s.id === id) as Song;

describe('ladder', () => {
  it('H1 shows part 2, H4 shows no lanes, H3 only the first note of each phrase, H2 one held note per phrase', () => {
    const melody = song('jingle-bells');
    const p2 = harmonyParts(melody, 2)[1]!;
    expect(ladderLanes(LADDER[0]!, melody, p2)).toBe(p2);
    expect(ladderLanes(LADDER[3]!, melody, p2)).toBeNull();
    const h3 = ladderLanes(LADDER[2]!, melody, p2)!;
    const h2 = ladderLanes(LADDER[1]!, melody, p2)!;
    expect(h3.notes.length).toBeGreaterThan(0);
    expect(h3.notes.length).toBeLessThan(p2.notes.length);
    expect(h2.notes.length).toBe(h3.notes.length);
    for (const nn of h2.notes) expect(nn.beats).toBeGreaterThanOrEqual(1);
  });
  it('a clash is never a wrong mark: the session has hit, clash, none and missed only', () => {
    const melody: Song = { ...song('jingle-bells'), notes: song('jingle-bells').notes.slice(0, 4) };
    const s = new FreeSession(melody, 1);
    const spb = 60 / melody.bpm;
    melody.notes.forEach((n, i) => {
      s.onEvent({ type: 'onset', t: n.beat * spb, midi: n.midi - (i === 0 ? 1 : 4) }, n.beat * spb);
      s.onEvent({ type: 'release', t: n.beat * spb + n.beats * spb * 0.9 }, n.beat * spb + n.beats * spb * 0.9);
    });
    const r = s.summary(100).results;
    expect(r[0]).toBe('clash');
    expect(r.slice(1)).toEqual(['hit', 'hit', 'hit']);
  });
  it('the setup panel follows the skill map: a step is open exactly when its node has every prerequisite known', () => {
    const store = createStore(null);
    const check = (): void => {
      const p = store.getProgression();
      for (const st of LADDER) {
        const needs = SKILLS.find((s) => s.id === st.id)!.needs;
        expect(stepUnlocked(p, st.n), st.id).toBe(needs.every((n) => known(p, n)));
      }
    };
    check();
    recordLadderRun(store, LADDER[0]!, new Array(20).fill(true), '2026-12-01');
    recordLadderRun(store, LADDER[0]!, new Array(20).fill(true), '2026-12-02');
    check();
  });
  it('steps open in order on mastery, and a run writes evidence to its node', () => {
    const store = createStore(null);
    expect(stepUnlocked(store.getProgression(), 1)).toBe(true);
    expect(stepUnlocked(store.getProgression(), 2)).toBe(false);
    recordLadderRun(store, LADDER[0]!, new Array(20).fill(true), '2026-12-01');
    expect(stepUnlocked(store.getProgression(), 2)).toBe(false); // one date
    recordLadderRun(store, LADDER[0]!, new Array(20).fill(true), '2026-12-02');
    expect(stepUnlocked(store.getProgression(), 2)).toBe(true);
    expect(stepUnlocked(store.getProgression(), 3)).toBe(false);
    const low = createStore(null);
    recordLadderRun(low, LADDER[0]!, [...new Array(15).fill(true), ...new Array(5).fill(false)], '2026-12-01');
    recordLadderRun(low, LADDER[0]!, [...new Array(15).fill(true), ...new Array(5).fill(false)], '2026-12-02');
    expect(stepUnlocked(low.getProgression(), 2)).toBe(false); // 75 % < 85 %
  });
});
