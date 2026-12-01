import { nodesOfNote, requirements } from '../../src/progress/evidence';
import type { SkillId } from '../../src/progress/skills';
import type { Song } from '../../src/song/types';
import { renderPerformance, type PerformanceOpts } from './virtualPlayer';

/** A player who knows exactly these skills. Anything the song needs beyond them is played wrong. */
export type PlayerModel = { knows: SkillId[] };

/** Ms an onset moves for the rhythm removals that are not tied to a note length. */
const SHIFT_MS = 150;
/** Written pitch from which the virtual squeak is above the tracker's range (measured: F5 seen, F sharp 5 not). */
const SQUEAK_BLIND_FROM = 78;

/**
 * The spec's removal (docs/plans/archive/2026-12-01-progression-design.md, "Skill-node table") for one node, merged into `o`.
 * `spb` = seconds per beat as rendered. Nodes without a removal here (E1, E2, M1) change nothing. T4: every note tongued (`tongueAll`, no slur).
 */
export function applyRemoval(id: SkillId, song: Song, o: PerformanceOpts, spb: number): void {
  const wrong = (i: number, midi: number): void => { o.wrongAt = { ...o.wrongAt, [i]: midi }; };
  const squeak = (i: number): void => { o.squeakAt = [...(o.squeakAt ?? []), i]; };
  const shift = (i: number, ms: number): void => { o.shiftMs = { ...o.shiftMs, [i]: (o.shiftMs?.[i] ?? 0) + ms }; };
  if (id === 'N11') o.centsOffset = 40;
  if (id === 'T2') o.wobbleCents = 30;
  if (id === 'T1') o.mergeRepeats = true;
  if (id === 'T4') { o.tongueAll = true; o.slurAt = []; }
  if (id === 'P1') o.tempo = 0.7;
  song.notes.forEach((n, i) => {
    const has = nodesOfNote(song, i).includes(id);
    if (!has) return;
    const prev = song.notes[i - 1];
    switch (id) {
      case 'N1': if (n.midi === 71) wrong(i, 69); break; // B to A
      case 'N2': wrong(i, 71); break; // C5 to B4
      case 'N3': case 'N4': case 'N5': case 'N6': case 'T3': squeak(i); break;
      // The squeak jumps an octave. From F sharp 5 up it lands above the tracker's 2600 Hz limit and is not seen
      // (measured, see the gap table), so those notes are played a tone low instead.
      case 'N12': case 'N13': if (n.midi >= SQUEAK_BLIND_FROM) wrong(i, n.midi - 2); else squeak(i); break;
      case 'N7': wrong(i, 67); break; // F sharp to G
      case 'N8': wrong(i, 66); break; // F to F sharp
      case 'N9': wrong(i, 71); break; // B flat to B
      case 'N10': wrong(i, 72); break; // C sharp to C
      case 'T5': wrong(i, n.midi - 1); break;
      case 'K1': wrong(i, n.midi + (song.keySig > 0 ? -1 : 1)); break; // the altered note played natural
      case 'R1': case 'R2': case 'R5': shift(i, SHIFT_MS); break;
      case 'R3': shift(i, 200); break;
      case 'R4': shift(i, -0.5 * spb * 1000); break; // 1.5 + 0.5 evened to 1 + 1
      case 'R6': shift(i, -0.25 * spb * 1000); break; // 0.75 + 0.25 evened to 0.5 + 0.5
      case 'R7': shift(i, 0.5 * spb * 1000); break; // moved onto the beat
      case 'M2': if (prev && n.beats === 0.5 && prev.beats === 1) shift(i, -0.25 * spb * 1000); break; // long-short pairs played straight
      default: break;
    }
  });
}

/** Render options for a player who plays every skill the song requires (N*, R*, M*) that he does not know in the spec's removed form. */
export function optsFor(model: PlayerModel, song: Song, seed = 1, base: PerformanceOpts = {}): PerformanceOpts {
  const o: PerformanceOpts = { ...base, seed };
  const spb = 60 / (song.bpm * (o.tempo ?? 1));
  for (const id of requirements(song)) if (!model.knows.includes(id)) applyRemoval(id, song, o, spb);
  return o;
}

/** The player's audio for a song. */
export function renderAs(model: PlayerModel, song: Song, seed = 1, base: PerformanceOpts = {}): Float32Array {
  return renderPerformance(song, optsFor(model, song, seed, base));
}
