import { barLength } from '../song/constants';
import type { Note, Song } from '../song/types';

/** A note shorter than this at Easy tempo, in seconds, may fold away. */
export const FOLD_BELOW_S = 0.25;

const EPS = 1e-3;

/** Beat positions inside a bar (in quarter-note beats) that carry the pulse. */
function mainBeats(timeSig: Song['timeSig']): number[] {
  const [num, den] = timeSig;
  if (den === 8) return [0, 1.5]; // 6/8: two dotted-quarter pulses
  if (num === 2) return [0, 1];
  if (num === 4) return [0, 2];
  return [0]; // 3/4
}

/**
 * The Easy version of a song: very short notes on weak beats fold into the note before them
 * (or after them, at the very start), so the backbone of the tune remains.
 * A note folds when it lasts under FOLD_BELOW_S seconds at `tempo` and is not on a main beat.
 * At most 1 in 3 notes of a bar fold, shortest first. Equal pitches are never merged (the model has no ties),
 * and a fold that would put two equal pitches side by side is skipped.
 * A song where nothing folds is returned as is, with `folded` 0.
 */
export function easyVersion(song: Song, tempo: number): { song: Song; folded: number } {
  const perBar = barLength(song.timeSig);
  const strong = mainBeats(song.timeSig);
  const secs = (n: Note): number => (n.beats * 60) / (song.bpm * tempo);
  const posOf = (n: Note): number => (((n.beat - song.pickupBeats) % perBar) + perBar) % perBar;
  const barOf = (n: Note): number => Math.floor((n.beat - song.pickupBeats + EPS) / perBar);
  const onMain = (n: Note): boolean => strong.some((s) => Math.abs(posOf(n) - s) < EPS || Math.abs(posOf(n) - s - perBar) < EPS);

  const bars = new Map<number, number[]>();
  song.notes.forEach((n, i) => bars.set(barOf(n), [...(bars.get(barOf(n)) ?? []), i]));
  const fold = new Set<number>();
  for (const idx of bars.values()) {
    const cand = idx.filter((i) => secs(song.notes[i]!) < FOLD_BELOW_S && !onMain(song.notes[i]!));
    // Shortest first, then the weaker position (further from a whole beat), then the later one.
    cand.sort((a, b) => {
      const na = song.notes[a]!;
      const nb = song.notes[b]!;
      return na.beats - nb.beats || (posOf(nb) % 1) - (posOf(na) % 1) || b - a;
    });
    // A fold must not make two equal pitches neighbours: repeats are the detector's hardest case.
    let room = Math.floor(idx.length / 3);
    for (const i of cand) {
      if (room === 0) break;
      let p = i - 1;
      while (p >= 0 && fold.has(p)) p--;
      let q = i + 1;
      while (q < song.notes.length && fold.has(q)) q++;
      if (p >= 0 && q < song.notes.length && song.notes[p]!.midi === song.notes[q]!.midi) continue;
      fold.add(i);
      room--;
    }
  }
  if (fold.size === 0 || fold.size >= song.notes.length) return { song, folded: 0 };

  const kept: Note[] = [];
  let lead: Note | null = null; // folded notes before the first kept note, as one span
  song.notes.forEach((n, i) => {
    const last = kept[kept.length - 1];
    if (!fold.has(i)) {
      if (lead && Math.abs(lead.beat + lead.beats - n.beat) < EPS) kept.push({ ...n, beat: lead.beat, beats: n.beats + lead.beats });
      else kept.push({ ...n });
      lead = null;
    } else if (last) {
      if (Math.abs(last.beat + last.beats - n.beat) < EPS) last.beats += n.beats;
    } else if (!lead) lead = { ...n };
    else if (Math.abs(lead.beat + lead.beats - n.beat) < EPS) lead.beats += n.beats;
  });
  return { song: { ...song, notes: kept }, folded: song.notes.length - kept.length };
}
