// The ear ladder for second harmony: four steps that take the lanes away one by one. Scoring is free harmony
// (freeScore), so a consonant note is never wrong. Each step is a skill node (H1-H4) with the usual evidence rule.
import { splitPhrases } from '../game/phrases';
import type { Note, Song } from '../song/types';
import type { TrackEvent } from '../audio/tracker';
import type { Store, Progression } from '../storage/store';
import { addOccurrences, known } from '../progress/evidence';
import type { SkillId } from '../progress/skills';
import { isOn } from '../features';
import { freeScore, impliedChord, type FreeResult } from './freeScore';

export type LadderLanes = 'full' | 'held' | 'first' | 'none';
export type LadderStep = { n: 1 | 2 | 3 | 4; id: SkillId; lanes: LadderLanes };

export const LADDER: LadderStep[] = [
  { n: 1, id: 'H1', lanes: 'full' },
  { n: 2, id: 'H2', lanes: 'held' },
  { n: 3, id: 'H3', lanes: 'first' },
  { n: 4, id: 'H4', lanes: 'none' },
];

const pc = (m: number): number => ((m % 12) + 12) % 12;

/** Index of the phrase each note of `song` belongs to. */
function phraseIndex(song: Song): number[] {
  const ph = splitPhrases(song);
  return song.notes.map((n) => Math.max(0, ph.findIndex((p, i) => n.beat >= p.fromBeat - 1e-9 && (n.beat < p.toBeat - 1e-9 || i === ph.length - 1))));
}

/** The implied chord (pitch classes) of each melody note's phrase. */
export function chordsOfNotes(song: Song): number[][] {
  const idx = phraseIndex(song);
  const chords = new Map<number, number[]>();
  for (const i of new Set(idx)) chords.set(i, impliedChord(song.notes.filter((_, k) => idx[k] === i)));
  return idx.map((i) => chords.get(i)!);
}

/**
 * What the lanes show at a step, or null for no lanes. `part2` is the second part as the player's recorder plays it.
 * H1: all of part 2. H2: one held note per phrase, a third or sixth below the phrase's first melody note, preferring a chord tone.
 * H3: only the first note of each phrase.
 */
export function ladderLanes(step: LadderStep, melody: Song, part2: Song, range: [number, number] = [60, 86]): Song | null {
  if (step.lanes === 'full') return part2;
  if (step.lanes === 'none') return null;
  const idx = phraseIndex(melody);
  const firsts = [...new Set(idx)].map((p) => idx.indexOf(p));
  if (step.lanes === 'first') return { ...part2, id: `${part2.id}-h3`, notes: firsts.map((i) => part2.notes[i]!) };
  const chords = chordsOfNotes(melody);
  const ph = splitPhrases(melody);
  const notes: Note[] = firsts.map((i, k) => {
    const m = melody.notes[i]!;
    const tones = chords[i]!;
    const pick = [-3, -4, -8, -9].map((d) => m.midi + d).filter((x) => x >= range[0] && x <= range[1]);
    const midi = pick.find((x) => tones.includes(pc(x))) ?? pick[0] ?? part2.notes[i]!.midi;
    const end = ph[k]?.toBeat ?? m.beat + m.beats;
    return { midi, beat: m.beat, beats: Math.max(m.beats, end - m.beat) };
  });
  return { ...part2, id: `${part2.id}-h2`, notes };
}

export type NoteResult = FreeResult | 'missed';
export type FreeSummary = { results: NoteResult[]; hits: number; total: number; stars: 0 | 1 | 2 | 3 };

type Played = { midi: number; o: number; r: number };

/**
 * Scores a free harmony. `t` of every event is seconds from the song's start (beat 0). A player note counts against
 * a melody note when it sounds for at least 100 ms (or 40 % of a shorter note) inside the note's window.
 * A hit beats a clash, a clash beats none, no overlapping note is a miss.
 */
export class FreeSession {
  readonly chords: number[][];
  private played: Played[] = [];
  private spb: number;

  constructor(private melody: Song, tempo: number) {
    this.spb = 60 / (melody.bpm * tempo);
    this.chords = chordsOfNotes(melody);
  }

  onEvent(e: TrackEvent, t: number): void {
    const last = this.played[this.played.length - 1];
    // A new onset ends the previous note (a slur has no release between).
    if (last && last.r === Infinity) last.r = t;
    // A release is stamped when the tracker confirms it, which can be later than the next onset's time.
    else if (last && e.type === 'onset') last.r = Math.min(last.r, t);
    if (e.type === 'onset') this.played.push({ midi: e.midi, o: t, r: Infinity });
  }

  /** Result of melody note `i`, given the time `now` (seconds) that closes any still-sounding note. */
  resultOf(i: number, now: number): NoteResult {
    const n = this.melody.notes[i]!;
    const s = n.beat * this.spb;
    const e = s + Math.max(0.08, n.beats * this.spb * 0.9);
    const need = Math.min(0.1, 0.4 * (e - s));
    let best: NoteResult = 'missed';
    for (const p of this.played) {
      const over = Math.min(p.r === Infinity ? now : p.r, e) - Math.max(p.o, s);
      if (over < need) continue;
      const r = freeScore(n.midi, p.midi, this.chords[i]);
      if (r === 'hit') return 'hit';
      if (r === 'clash' || best === 'missed') best = r;
    }
    return best;
  }

  summary(now: number): FreeSummary {
    const results = this.melody.notes.map((_, i) => this.resultOf(i, now));
    const hits = results.filter((r) => r === 'hit').length;
    const rate = results.length ? hits / results.length : 0;
    return { results, hits, total: results.length, stars: rate >= 0.9 ? 3 : rate >= 0.75 ? 2 : rate >= 0.5 ? 1 : 0 };
  }
}

/** Steps open in order: H1 always, then one step per mastered step before it. */
export function stepUnlocked(p: Progression, n: number): boolean {
  return n <= 1 || known(p, LADDER[n - 2]!.id);
}

/** Adds one run's note hits to the step's evidence (the usual rule: 85 % over the last 20 notes, on 2 dates). */
export function recordLadderRun(store: Store, step: LadderStep, hits: boolean[], date: string): void {
  if (!isOn(store, 'progression') || hits.length === 0) return;
  store.updateProgression((p) => { p.evidence[step.id] = addOccurrences(p.evidence[step.id], hits, date, step.id); });
}
