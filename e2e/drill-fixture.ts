import { LIBRARY } from '../src/library/songs';
import { makeDrill } from '../src/game/drills';
import type { NoteStat } from '../src/game/weakness';

/** The shortest library song (the one make-wav renders), its first changing pair, and the drill for that pair. */
export const source = LIBRARY.reduce((a, b) => (b.notes.length < a.notes.length ? b : a));
const at = source.notes.findIndex((n, i) => i > 0 && n.midi !== source.notes[i - 1]!.midi);
export const pair = { from: source.notes[at - 1]!.midi, to: source.notes[at]!.midi };
export const drill = makeDrill({ kind: 'transition', ...pair }, source);

/** One stored run in which the pair's second note was missed (a transition weakness once it is seen 3 times). */
export function weakRun(): NoteStat[] {
  return source.notes.map((n, i) => ({
    midi: n.midi, prevMidi: i > 0 ? source.notes[i - 1]!.midi : null, grade: i === at ? null : 'perfect',
    cents: 0, wobble: 2, clean: true, dtMs: null, beats: n.beats, firstTry: i !== at,
  }));
}
