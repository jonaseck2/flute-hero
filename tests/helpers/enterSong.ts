import type { EditorAction } from '../../src/entry/editorModel';
import type { Note } from '../../src/song/types';

type Piece = { beats: number; dot: boolean; units: number };
// The editor's lengths in twelfths of a beat, plain and dotted (no dotted sixteenth).
const PIECES: Piece[] = [
  { beats: 4, dot: true, units: 72 }, { beats: 4, dot: false, units: 48 },
  { beats: 2, dot: true, units: 36 }, { beats: 2, dot: false, units: 24 },
  { beats: 1, dot: true, units: 18 }, { beats: 1, dot: false, units: 12 },
  { beats: 0.5, dot: true, units: 9 }, { beats: 0.5, dot: false, units: 6 },
  { beats: 1 / 3, dot: true, units: 6 }, { beats: 1 / 3, dot: false, units: 4 },
  { beats: 0.25, dot: false, units: 3 },
];

/** Fewest editor lengths that sum to `units` twelfths. Throws when no sum fits. */
function split(units: number): Piece[] {
  const best: (Piece[] | null)[] = [[]];
  for (let u = 1; u <= units; u++) {
    best[u] = null;
    for (const p of PIECES) {
      const prev = u >= p.units ? best[u - p.units] : null;
      if (prev && (!best[u] || prev.length + 1 < best[u]!.length)) best[u] = [...prev, p];
    }
  }
  const r = best[units];
  if (!r) throw new Error(`${units}/12 beat cannot be entered`);
  return r;
}

/** The key presses that enter `notes` in the editor, as a person would: length, dot, key, tie, rest. */
export function songToActions(notes: Note[]): EditorAction[] {
  const out: EditorAction[] = [];
  let len: Piece['beats'] = 1;
  let dot = false;
  const choose = (p: Piece): void => {
    if (p.beats !== len) {
      out.push({ t: 'length', beats: p.beats });
      len = p.beats;
      dot = false;
    }
    if (p.dot !== dot) {
      out.push({ t: 'dot' });
      dot = p.dot;
    }
  };
  let cursor = 0;
  for (const n of [...notes].sort((a, b) => a.beat - b.beat)) {
    const gap = Math.round((n.beat - cursor) * 12);
    if (gap > 0) for (const p of split(gap)) { choose(p); out.push({ t: 'rest' }); }
    split(Math.round(n.beats * 12)).forEach((p, i) => {
      choose(p);
      out.push(i === 0 ? { t: 'note', midi: n.midi } : { t: 'tie' });
    });
    cursor = n.beat + n.beats;
  }
  return out;
}
