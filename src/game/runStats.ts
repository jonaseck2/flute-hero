import type { Mode, Song } from '../song/types';
import type { GradedJudgement } from './grading';
import type { ToneSample } from './tone';
import { isClean } from './tone';
import type { NoteStat } from './weakness';

/** A resolved judgement with the onset error the run measured (Play-along only; null or missing otherwise). */
export type RunJudgement = GradedJudgement & { dtMs?: number | null; slur?: boolean };

/**
 * Per-note stats of one run, one entry per `song.notes[i]` in order. `judgements` holds the resolved
 * ones (the last per index wins), `tones[i]` the tone of note i or null. `shift` is the semitone
 * shift of the notes played against the stored song: stats are kept in the stored song's pitch.
 * firstTry: Practice needs `perfect`. Play-along takes the judgement's own firstTry (false after a neighbour or wrong
 * note came before the hit); a note with no judgement is false.
 */
export function statsOfRun(
  song: Pick<Song, 'notes'>, judgements: RunJudgement[], tones: (ToneSample | null)[], mode: Mode, shift = 0,
): NoteStat[] {
  const by = new Map<number, RunJudgement>();
  for (const j of judgements) by.set(j.index, j);
  return song.notes.map((n, i) => {
    const j = by.get(i);
    const grade = j?.grade ?? null;
    const s = tones[i] ?? null;
    return {
      midi: n.midi - shift,
      prevMidi: i > 0 ? song.notes[i - 1]!.midi - shift : null,
      grade,
      cents: s ? s.cents : 0,
      wobble: s ? s.wobble : 0,
      clean: s ? isClean(s) : false,
      dtMs: j?.dtMs ?? null,
      beats: n.beats,
      firstTry: mode === 'practice' ? grade === 'perfect' : j ? j.firstTry : false,
      squeak: s ? s.squeak : false,
      slur: j?.slur === true,
    };
  });
}
