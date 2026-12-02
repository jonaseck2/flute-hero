// CPMS evaluation (plan Task 7): the spike-2 scanner on the 600 CPMS test line photos.
// CPMS (https://github.com/itec-hust/CPMS; no licence file, used by the owner's decision) labels each line with a
// token sequence and no note positions, so prediction and label are aligned as sequences (edit distance on
// pitch), as in Liu et al. 2023. pitch = notes with the right pitch / labelled notes; type = right note type
// (incl. dot) / labelled notes; note = both right / labelled notes.
// Usage: npx tsx scripts/cpms-eval.ts [CPMS_DATA_DIR]   (default ~/flute-hero-private/data/cpms)
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { NOTE_TYPES, NOTE_TYPE_BEATS } from '../src/scan2/classes';
import type { Gray } from '../src/scan/omr';
import { scanSheetDetector } from '../src/scan2/scan';
import { scanSheetSeq } from '../src/scan2/seq';
import { loadModels, loadSeqModels } from './scan2-models';

type Lab = { midi: number; type: string; dotted: boolean };
type Item = { id: string; notes: Lab[] };

// --engine detector (default) | seq
const argv = process.argv.slice(2);
const ei = argv.indexOf('--engine');
const engine = ei >= 0 ? argv.splice(ei, 2)[1]! : 'detector';
const dir = argv[0] ?? `${homedir()}/flute-hero-private/data/cpms`;
const items: Item[] = JSON.parse(readFileSync(`${dir}/sequences-test.json`, 'utf8'));
const scan = engine === 'seq'
  ? await (async () => { const m = await loadSeqModels(); return (img: Gray) => scanSheetSeq(img, m); })()
  : await (async () => { const m = await loadModels(); return (img: Gray) => scanSheetDetector(img, m); })();
console.log(`engine ${engine}`);

function typeOf(beats: number): { type: string; dotted: boolean } {
  for (let k = 0; k < NOTE_TYPES.length; k++) {
    if (Math.abs(beats - NOTE_TYPE_BEATS[k]!) < 1e-6) return { type: NOTE_TYPES[k]!, dotted: false };
    if (Math.abs(beats - 1.5 * NOTE_TYPE_BEATS[k]!) < 1e-6) return { type: NOTE_TYPES[k]!, dotted: true };
  }
  return { type: '?', dotted: false };
}

function align(det: number[], gt: number[]): [number, number][] {
  const n = det.length, m = gt.length;
  const D = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i]![j] = Math.min(D[i - 1]![j]! + 1, D[i]![j - 1]! + 1, D[i - 1]![j - 1]! + (det[i - 1] === gt[j - 1] ? 0 : 1));
  const pairs: [number, number][] = [];
  let i = n, j = m;
  while (i > 0 && j > 0) {
    if (D[i]![j] === D[i - 1]![j - 1]! + (det[i - 1] === gt[j - 1] ? 0 : 1)) { pairs.push([i - 1, j - 1]); i--; j--; }
    else if (D[i]![j] === D[i - 1]![j]! + 1) i--; else j--;
  }
  return pairs.reverse();
}

const groups: Record<string, { gt: number; pitch: number; type: number; note: number; det: number; lines: number; ms: number }> = {};
const add = (g: string) => (groups[g] ??= { gt: 0, pitch: 0, type: 0, note: 0, det: 0, lines: 0, ms: 0 });
const confusion = new Map<string, number>();
for (const it of items) {
  const [w, h] = readFileSync(`${dir}/test-gray/${it.id}.dim`, 'utf8').trim().split(' ').map(Number);
  const img = { w: w!, h: h!, data: new Uint8Array(readFileSync(`${dir}/test-gray/${it.id}.gray`)) };
  const t0 = performance.now();
  const res = await scan(img);
  const ms = performance.now() - t0;
  const det = res.notes.map((n) => ({ midi: n.midi, ...typeOf(n.beats) }));
  const pairs = align(det.map((d) => d.midi), it.notes.map((g) => g.midi));
  let p = 0, t = 0, b = 0;
  for (const [a, g] of pairs) {
    const pr = det[a]!, gl = it.notes[g]!;
    const pOk = pr.midi === gl.midi, tOk = pr.type === gl.type && pr.dotted === gl.dotted;
    p += +pOk; t += +tOk; b += +(pOk && tOk);
    const k = `${gl.type}${gl.dotted ? '.' : ''} -> ${pr.type}${pr.dotted ? '.' : ''}`;
    confusion.set(k, (confusion.get(k) ?? 0) + 1);
  }
  for (const g of ['all', `suffix-${it.id.split('-').pop()}`]) {
    const s = add(g);
    s.gt += it.notes.length; s.pitch += p; s.type += t; s.note += b; s.det += det.length; s.lines++; s.ms += ms;
  }
}
const pct = (a: number, n: number) => (100 * a / n).toFixed(2).padStart(6) + '%';
console.log('group       lines  labelled  detected   pitch    type    note   ms/line');
for (const [g, s] of Object.entries(groups)) console.log(`${g.padEnd(11)} ${String(s.lines).padStart(5)} ${String(s.gt).padStart(9)} ${String(s.det).padStart(9)} ${pct(s.pitch, s.gt)} ${pct(s.type, s.gt)} ${pct(s.note, s.gt)} ${(s.ms / s.lines).toFixed(0).padStart(8)}`);
console.log('Liu et al. 2023 on the same 600 lines: pitch 99.23%, type 96.87%, note 96.29%');
console.log('type confusion among pitch-aligned notes (label -> predicted), top 15:');
for (const [k, v] of [...confusion].sort((a, b) => b[1] - a[1]).slice(0, 15)) console.log(`  ${k.padEnd(28)} ${v}`);
