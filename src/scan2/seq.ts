// Spike 2 sequence arm: the same staves and strips as the detector arm, read by one CRNN-CTC per strip
// (scan-train/seq_model.py). Tokens: bar, r_<type>[.], n<midi>_<type>[.] (scan-train/seq_tokens.py VOCAB order).
import type { Gray, ScanNote, ScanOptions, ScanResult } from '../scan/omr';
import { NOTE_TYPES, NOTE_TYPE_BEATS } from './classes';
import type { Session } from './detect';
import { findStaves, stripFor } from './scan';
import { STRIP_H, estimateSpacing, fromStrip, type Box } from './strip';

export type SeqModels = { staff: Session; seq: Session };

const MIDI_LO = 55, MIDI_HI = 90;
const DOTS = ['', '.'];
export const SEQ_VOCAB: string[] = [
  'bar',
  ...NOTE_TYPES.flatMap((t) => DOTS.map((d) => `r_${t}${d}`)),
  ...Array.from({ length: MIDI_HI - MIDI_LO + 1 }, (_, k) => MIDI_LO + k).flatMap((m) => NOTE_TYPES.flatMap((t) => DOTS.map((d) => `n${m}_${t}${d}`))),
];
const V = SEQ_VOCAB.length + 1;   // + CTC blank at 0

/** Greedy CTC: best class per step, merge repeats, drop blanks. Also returns the step and probability of each token. */
export function greedyCtc(logp: Float32Array, steps: number): { tok: string; step: number; p: number }[] {
  const out: { tok: string; step: number; p: number }[] = [];
  let prev = 0;
  for (let t = 0; t < steps; t++) {
    let best = 0;
    for (let c = 1; c < V; c++) if (logp[t * V + c]! > logp[t * V + best]!) best = c;
    if (best !== 0 && best !== prev) out.push({ tok: SEQ_VOCAB[best - 1]!, step: t, p: Math.exp(logp[t * V + best]!) });
    prev = best;
  }
  return out;
}

export function tokenBeats(tok: string): number {
  const typ = tok.slice(tok.indexOf('_') + 1).replace('.', '');
  return NOTE_TYPE_BEATS[NOTE_TYPES.indexOf(typ as (typeof NOTE_TYPES)[number])]! * (tok.endsWith('.') ? 1.5 : 1);
}

export async function scanSheetSeq(full: Gray, models: SeqModels, opts: ScanOptions = {}): Promise<ScanResult & { tokens: { staff: number; tok: string }[] }> {
  const { img, toImage, staffDets, used, staves } = await findStaves(full, models.staff, opts);
  const notes: ScanNote[] = [];
  const tokens: { staff: number; tok: string }[] = [];
  let barlines = 0;
  for (const si of used) {
    const d = staffDets[si]!;
    const box: Box = [d.x0, d.y0, d.x1, d.y1];
    const spacing = estimateSpacing(img, box);
    if (!(spacing >= 4 && spacing <= 60)) continue;
    const { strip, tf } = stripFor(img, box, spacing);
    const w = Math.ceil(strip.w / 4) * 4;
    const x = new Float32Array(STRIP_H * w);            // (255 - px) / 255, zero (white) padding on the right
    for (let r = 0; r < STRIP_H; r++) for (let c = 0; c < strip.w; c++) x[r * w + c] = (255 - strip.data[r * strip.w + c]!) / 255;
    const logp = await models.seq.run('strip', x, [1, 1, STRIP_H, w]);
    const yMid = (d.y0 + d.y1) / 2;
    for (const { tok, step, p } of greedyCtc(logp, Math.floor(strip.w / 4))) {
      tokens.push({ staff: si, tok });
      if (tok === 'bar') { barlines++; continue; }
      if (!tok.startsWith('n')) continue;
      const midi = Number(tok.slice(1, tok.indexOf('_')));
      const [px] = fromStrip(tf, step * 4 + 2, 0);       // CTC step -> strip column -> page x; y: the staff centre
      const [ix, iy] = toImage(px, yMid);
      notes.push({ midi, beats: tokenBeats(tok), staff: si, x: ix, y: iy, pitchConf: p, durConf: p, pitchAlts: [], durAlts: [] });
    }
  }
  return { notes, staves, used, barlines, keySig: 0, tokens };
}
