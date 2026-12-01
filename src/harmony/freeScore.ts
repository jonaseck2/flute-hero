// Free-harmony scoring: any note that harmonises with the melody scores. A consonant note is never wrong.
import type { Note } from '../song/types';

export type FreeResult = 'hit' | 'clash' | 'none';

const pc = (m: number): number => ((m % 12) + 12) % 12;

/**
 * Scores one played pitch against the sounding melody pitch (written MIDI both), on the signed interval.
 * Clash: a semitone or tritone (mod 12). Below the melody, a hit is (melody - played) mod 12 in {0, 3, 4, 7, 8, 9}:
 * a third, fifth or sixth, or an octave or more below. Above the melody, a hit is (played - melody) mod 12 in
 * {3, 4, 7, 8, 9}. A unison, or the melody's own pitch class above it (an octave up), is `none`, also as a chord tone:
 * a copy of the melody never scores. Any other note scores when it is a chord tone of the phrase's implied chord.
 * `chordTones` are MIDI pitches or pitch classes.
 */
export function freeScore(melodyMidi: number, playedMidi: number, chordTones: number[] = []): FreeResult {
  const d = pc(melodyMidi - playedMidi);
  if (d === 1 || d === 11 || d === 6) return 'clash';
  if (playedMidi >= melodyMidi && d === 0) return 'none';
  const up = pc(playedMidi - melodyMidi);
  if (playedMidi < melodyMidi ? [0, 3, 4, 7, 8, 9].includes(d) : [3, 4, 7, 8, 9].includes(up)) return 'hit';
  return chordTones.some((c) => pc(c) === pc(playedMidi)) ? 'hit' : 'none';
}

/**
 * The triad (three pitch classes, root first) that covers the most melody notes on strong beats.
 * A strong beat is an integer beat (weight 3). Other notes weigh 1. Ties go to the chord that holds the last note, then the lower root, then major.
 */
export function impliedChord(phrase: Note[]): number[] {
  if (phrase.length === 0) return [0, 4, 7];
  const last = pc(phrase[phrase.length - 1]!.midi);
  let best: { chord: number[]; score: number; tail: number } | null = null;
  for (let root = 0; root < 12; root++) {
    for (const third of [4, 3]) {
      const chord = [root, (root + third) % 12, (root + 7) % 12];
      const score = phrase.reduce((s, n) => s + (chord.includes(pc(n.midi)) ? (Number.isInteger(n.beat) ? 3 : 1) : 0), 0);
      const tail = chord.includes(last) ? 1 : 0;
      if (!best || score > best.score || (score === best.score && tail > best.tail)) best = { chord, score, tail };
    }
  }
  return best!.chord;
}
