// The sequence arm's token stream to a playable song. Rests advance time (the spike's note list drops
// them, which shifts every later note); bar lines give the metre and the pickup.
import type { Song, TimeSig } from '../song/types';
import { deriveKeySig } from '../song/keySig';
import { toImportedSong, type ImportLine } from '../entry/importSong';
import { tokenBeats } from './seq';

export type ScanToken = { staff: number; tok: string };

/** Bar lengths in quarter beats and the metre each one maps to. 3 beats reads as 3/4, never 6/8. */
const METRES: [number, TimeSig][] = [[2, [2, 4]], [3, [3, 4]], [4, [4, 4]]];
const snap = (x: number): number => Math.round(x * 12) / 12;

/** The staves the tokens touch, in reading order, with their note counts. */
export function scanStaves(tokens: ScanToken[]): { staff: number; notes: number }[] {
  const out: { staff: number; notes: number }[] = [];
  for (const t of tokens) {
    let s = out.find((o) => o.staff === t.staff);
    if (!s) out.push((s = { staff: t.staff, notes: 0 }));
    if (t.tok.startsWith('n')) s.notes++;
  }
  return out;
}

/** The tokens of the kept staves as one line. Tick 0 is a bar line, as `toImportedSong` expects. */
export function scanToLine(tokens: ScanToken[], keep: Set<number>, label = 'Scan'): ImportLine {
  let t = 0;
  const bars: number[] = [];
  const raw: { midi: number; start: number; len: number }[] = [];
  for (const { staff, tok } of tokens) {
    if (!keep.has(staff)) continue;
    if (tok === 'bar') {
      // A staff that ends and the next that starts with a bar line give one bar line.
      if (bars[bars.length - 1] !== t) bars.push(t);
      continue;
    }
    const len = tokenBeats(tok);
    if (tok.startsWith('n')) raw.push({ midi: Number(tok.slice(1, tok.indexOf('_'))), start: t, len });
    t = snap(t + len);
  }
  const lengths = new Map<number, number>();
  for (let i = 1; i < bars.length; i++) {
    const len = snap(bars[i]! - bars[i - 1]!);
    lengths.set(len, (lengths.get(len) ?? 0) + 1);
  }
  let timeSig: TimeSig = [4, 4];
  let bar = 4;
  let best = 0;
  for (const [len, sig] of METRES) {
    const n = lengths.get(len) ?? 0;
    if (n > best) { best = n; timeSig = sig; bar = len; }
  }
  const first = bars.find((b) => b > 0);
  const pickup = first !== undefined && first < bar ? first : 0;
  const shift = pickup ? bar - pickup : 0;
  const notes = raw.map((n) => ({ midi: n.midi, startQ: n.start + shift, lenQ: n.len }));
  return { label, noteCount: notes.length, notes, bpm: 90, timeSig, keySig: deriveKeySig(notes.map((n) => ({ midi: n.midi, beat: n.startQ, beats: n.lenQ }))) };
}

/** A song from the kept staves, or null when nothing playable is left. */
export function scanToSong(tokens: ScanToken[], keep: Set<number>, title: string): Song | null {
  const line = scanToLine(tokens, keep);
  return line.notes.length ? toImportedSong(line, title, 'scan') : null;
}
