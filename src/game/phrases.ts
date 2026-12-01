import type { Song } from '../song/types';
import type { Store } from '../storage/store';

export type Phrase = { fromBeat: number; toBeat: number };

const EPS = 1e-9;
const MAX_BARS = 4;

/** Whether the bar ending at `end` closes on a rest of at least one beat or a note of at least two beats. */
function closesBar(song: Song, end: number): boolean {
  let last: { beat: number; beats: number } | null = null;
  for (const n of song.notes) if (n.beat < end - EPS && (!last || n.beat > last.beat)) last = n;
  if (!last) return true;
  const gap = end - Math.min(end, last.beat + last.beats);
  return gap >= 1 - EPS || last.beats >= 2 - EPS;
}

/**
 * Splits a song into phrases of 2 to 4 bars. The pickup belongs to phrase 1. From bar 2 of a phrase, it
 * closes at the first bar line where the bar ends in a rest of at least 1 beat or a note of at least 2
 * beats, and in any case after 4 bars. A 1-bar tail joins the previous phrase. When that would make 5
 * bars, the last two phrases share them as 3 + 2. Pure and deterministic.
 */
export function splitPhrases(song: Song): Phrase[] {
  if (song.notes.length === 0) return [];
  const q = (song.timeSig[0] * 4) / song.timeSig[1];
  const pickup = song.pickupBeats;
  const maxEnd = Math.max(...song.notes.map((n) => n.beat + n.beats));
  const bars = Math.max(1, Math.ceil((maxEnd - pickup) / q - EPS));
  const barEnd = (b: number): number => pickup + b * q; // end of bar b (1-based); bar 0 is the pickup
  const cuts: number[] = []; // bar counts at which a phrase ends
  let start = 0;
  for (let b = 1; b <= bars; b++) {
    const len = b - start;
    if (len >= MAX_BARS || (len >= 2 && closesBar(song, barEnd(b)))) {
      cuts.push(b);
      start = b;
    }
  }
  if (cuts[cuts.length - 1] !== bars) cuts.push(bars);
  const last = cuts.length >= 2 ? bars - cuts[cuts.length - 2]! : bars;
  if (cuts.length >= 2 && last === 1) {
    const prevStart = cuts.length >= 3 ? cuts[cuts.length - 3]! : 0;
    const prevLen = cuts[cuts.length - 2]! - prevStart;
    if (prevLen >= MAX_BARS) cuts[cuts.length - 2] = bars - 2;
    else cuts.splice(cuts.length - 2, 1);
  }
  let from = 0;
  return cuts.map((c) => {
    const p = { fromBeat: from === 0 ? 0 : barEnd(from), toBeat: barEnd(c) };
    from = c;
    return p;
  });
}

/** The practice order: A, B, A+B, C, D, C+D, ..., then the whole song. A lone last phrase is its own step. */
export function phrasePlan(phrases: Phrase[]): Phrase[] {
  if (phrases.length === 0) return [];
  const out: Phrase[] = [];
  for (let i = 0; i < phrases.length; i += 2) {
    const a = phrases[i]!;
    const b = phrases[i + 1];
    out.push(a);
    if (b) out.push(b, { fromBeat: a.fromBeat, toBeat: b.toBeat });
  }
  const whole = { fromBeat: phrases[0]!.fromBeat, toBeat: phrases[phrases.length - 1]!.toBeat };
  const end = out[out.length - 1]!;
  if (end.fromBeat !== whole.fromBeat || end.toBeat !== whole.toBeat) out.push(whole);
  return out;
}

/** The index of the single phrase that `bars` covers exactly, or -1 (a pair or the whole song is not one). */
export function phraseIndex(phrases: Phrase[], bars: Phrase): number {
  return phrases.findIndex((p) => Math.abs(p.fromBeat - bars.fromBeat) < EPS && Math.abs(p.toBeat - bars.toBeat) < EPS);
}

/**
 * A Practice loop pass ended over `bars`. When that is one phrase, a clean pass (every note first-try)
 * adds one to its streak and any other pass resets it. Two in a row mark it learned. Returns true when
 * this pass newly marked the phrase. A learned phrase stays learned.
 */
export function recordPhrasePass(store: Store, song: Song, bars: Phrase, clean: boolean): boolean {
  const i = phraseIndex(splitPhrases(song), bars);
  if (i < 0) return false;
  const streak = clean ? store.getPhraseStreak(song.id, i) + 1 : 0;
  store.setPhraseStreak(song.id, i, streak);
  if (streak >= 2 && !store.getPhraseProgress(song.id)[i]) {
    store.markPhraseLearned(song.id, i);
    store.setPhraseStreak(song.id, i, 0);
    return true;
  }
  return false;
}

/** The first and last phrase index that a plan step covers. */
export function phraseSpan(phrases: Phrase[], step: Phrase): [number, number] {
  const a = phrases.findIndex((p) => Math.abs(p.fromBeat - step.fromBeat) < EPS);
  const b = phrases.findIndex((p) => Math.abs(p.toBeat - step.toBeat) < EPS);
  return [Math.max(0, a), Math.max(0, b)];
}
