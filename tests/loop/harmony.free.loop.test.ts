import { describe, expect, it } from 'vitest';
import { LIBRARY } from '../../src/library/songs';
import { harmonyParts } from '../../src/duet/harmony';
import { LEVELS } from '../../src/game/levels';
import { NoteTracker } from '../../src/audio/tracker';
import { SOPRANO } from '../../src/song/instruments';
import type { Song } from '../../src/song/types';
import { FreeSession } from '../../src/harmony/ladder';
import { mulberry32 } from '../helpers/tone';
import { LEAD_S, renderPerformance } from '../helpers/virtualPlayer';
import { runOffline } from '../helpers/offline';

// Free harmony, closed loop: the virtual player plays a part of its own choosing against the melody. The audio
// goes through analyseFrame -> NoteTracker -> FreeSession, as harmonyLadder.ts runs it.
const SR = 48000;
const IDS = ['jingle-bells', 'skye-boat-song', 'uti-grona-lunden'];
const NOTES = 24;
const TEMPO = LEVELS.easy.tempo;
const MAJOR = [0, 2, 4, 5, 7, 9, 11];

const take = (id: string): Song => {
  const s = LIBRARY.find((x) => x.id === id) as Song;
  return { ...s, notes: s.notes.slice(0, NOTES) };
};

/** Free harmony: the diatonic third below, with 20 % sixths below (seeded). */
function thirdsWithSixths(song: Song, seed: number): Song {
  const rand = mulberry32(seed);
  const third = harmonyParts(song, 2)[1]!;
  const tonic = (((song.keySig * 7) % 12) + 12) % 12;
  const inKey = (m: number): boolean => MAJOR.includes((((m - tonic) % 12) + 12) % 12);
  const notes = third.notes.map((n, i) => {
    if (rand() >= 0.2) return n;
    const m = song.notes[i]!.midi;
    const six = [m - 8, m - 9].find((x) => inKey(x) && x >= 60);
    return six === undefined ? n : { ...n, midi: six };
  });
  return { ...third, notes };
}

type Out = { hits: number; clash: number; total: number; results: string[] };

function play(melody: Song, played: Song): Out {
  const audio = renderPerformance(played, { tempo: TEMPO, jitterMs: 20, centsOffset: 8, harmonics: [1, 0.25, 0.08], seed: 5, sampleRate: SR });
  const frames = runOffline(audio, SR, 800, SOPRANO);
  const tracker = new NoteTracker({ range: SOPRANO.range });
  const session = new FreeSession(melody, TEMPO);
  for (const f of frames) for (const e of tracker.push(f)) session.onEvent(e, e.t - LEAD_S);
  const end = audio.length / SR - LEAD_S;
  const s = session.summary(end);
  return { hits: s.hits, clash: s.results.filter((r) => r === 'clash').length, total: s.total, results: s.results };
}

/** A part one semitone from the melody (below, or above where below leaves the range). */
const semitones = (song: Song): Song => ({ ...song, notes: song.notes.map((n) => ({ ...n, midi: n.midi - 1 >= 60 ? n.midi - 1 : n.midi + 1 })) });

describe('free harmony closed loop', () => {
  it('thirds below with 20 % sixths: at least 90 % hits and no clash, on 3 songs', { timeout: 120_000 }, () => {
    let hits = 0;
    let total = 0;
    for (const id of IDS) {
      const melody = take(id);
      const r = play(melody, thirdsWithSixths(melody, 11));
      console.log(`free harmony ${id}: ${r.hits}/${r.total} hits, ${r.clash} clash`);
      expect(r.clash, id).toBe(0);
      expect(r.hits / r.total, id).toBeGreaterThanOrEqual(0.9);
      hits += r.hits;
      total += r.total;
    }
    console.log(`free harmony thirds+sixths: ${hits}/${total} = ${((100 * hits) / total).toFixed(1)} %`);
  });

  it('an all-semitone part scores under 10 % hits', { timeout: 120_000 }, () => {
    let hits = 0;
    let total = 0;
    for (const id of IDS) {
      const melody = take(id);
      const r = play(melody, semitones(melody));
      console.log(`semitone part ${id}: ${r.hits}/${r.total} hits, ${r.clash} clash`);
      hits += r.hits;
      total += r.total;
    }
    console.log(`semitone part: ${hits}/${total} = ${((100 * hits) / total).toFixed(1)} %`);
    expect(hits / total).toBeLessThan(0.1);
  });

  it('the melody alone (the player copies it) scores 0 hits', { timeout: 120_000 }, () => {
    for (const id of IDS) {
      const melody = take(id);
      const r = play(melody, melody);
      console.log(`melody alone ${id}: ${r.hits}/${r.total} hits`);
      expect(r.hits, id).toBe(0);
    }
  });

  it('silence scores 0 hits and every note is missed', () => {
    const melody = take(IDS[0]!);
    const s = new FreeSession(melody, TEMPO);
    const sum = s.summary(60);
    expect(sum.hits).toBe(0);
    expect(sum.results.every((r) => r === 'missed')).toBe(true);
  });
});
