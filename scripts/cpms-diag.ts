// Diagnostics for the detector arm on CPMS (not a scoring script): where are notes lost?
// Prints staff counts, head counts vs labels, pitch-difference histogram over aligned notes, and per-line worst cases.
// Usage: npx tsx scripts/cpms-diag.ts [N]   (first N lines, default 600)
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { SYMBOL_CLASSES } from '../src/scan2/classes';
import { scanSheetDetector, type DetectorDebug } from '../src/scan2/scan';
import { loadModels } from './scan2-models';

type Lab = { midi: number; type: string; dotted: boolean };
const dir = `${homedir()}/flute-hero-private/data/cpms`;
const items: { id: string; notes: Lab[] }[] = JSON.parse(readFileSync(`${dir}/sequences-test.json`, 'utf8'));
const N = Number(process.argv[2] ?? items.length);
const m = await loadModels();

function align(det: number[], gt: number[]): [number, number][] {
  const n = det.length, k = gt.length;
  const D = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: k + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= k; j++) D[i]![j] = Math.min(D[i - 1]![j]! + 1, D[i]![j - 1]! + 1, D[i - 1]![j - 1]! + (det[i - 1] === gt[j - 1] ? 0 : 1));
  const pairs: [number, number][] = [];
  let i = n, j = k;
  while (i > 0 && j > 0) {
    if (D[i]![j] === D[i - 1]![j - 1]! + (det[i - 1] === gt[j - 1] ? 0 : 1)) { pairs.push([i - 1, j - 1]); i--; j--; }
    else if (D[i]![j] === D[i - 1]![j]! + 1) i--; else j--;
  }
  return pairs.reverse();
}

const staffHist = new Map<number, number>();
const diffHist = new Map<number, number>();
const clsCount = new Map<string, number>();
const rows: { id: string; gt: number; det: number; heads: number; staves: number; pitch: number; key: number; meanDiff: number }[] = [];
for (const it of items.slice(0, N)) {
  const [w, h] = readFileSync(`${dir}/test-gray/${it.id}.dim`, 'utf8').trim().split(' ').map(Number);
  const img = { w: w!, h: h!, data: new Uint8Array(readFileSync(`${dir}/test-gray/${it.id}.gray`)) };
  const dbg = {} as DetectorDebug;
  const res = await scanSheetDetector(img, m, {}, dbg);
  staffHist.set(dbg.staves.length, (staffHist.get(dbg.staves.length) ?? 0) + 1);
  let heads = 0;
  for (const s of dbg.symbols) for (const d of s.dets) {
    const c = SYMBOL_CLASSES[d.cls]!;
    clsCount.set(c, (clsCount.get(c) ?? 0) + 1);
    if (c.startsWith('notehead')) heads++;
  }
  const det = res.notes.map((n) => n.midi), gt = it.notes.map((g) => g.midi);
  const pairs = align(det, gt);
  let ok = 0, sum = 0;
  for (const [a, g] of pairs) {
    const d = det[a]! - gt[g]!;
    diffHist.set(d, (diffHist.get(d) ?? 0) + 1);
    ok += +(d === 0); sum += d;
  }
  rows.push({ id: it.id, gt: gt.length, det: det.length, heads, staves: dbg.staves.length, pitch: ok / gt.length, key: res.keySig ?? 0, meanDiff: pairs.length ? sum / pairs.length : 0 });
}
console.log('staves found per line:', [...staffHist].sort((a, b) => a[0] - b[0]));
console.log('pitch diff (det - label) over aligned notes:', [...diffHist].sort((a, b) => b[1] - a[1]).slice(0, 14));
console.log('symbol detections by class:', [...clsCount].sort((a, b) => b[1] - a[1]));
const sum = (f: (r: (typeof rows)[0]) => number) => rows.reduce((p, r) => p + f(r), 0);
console.log(`lines ${rows.length}: labelled ${sum((r) => r.gt)}, heads detected ${sum((r) => r.heads)}, notes out ${sum((r) => r.det)}`);
const buckets = [0, 0.25, 0.5, 0.75, 0.9, 1.01];
for (let b = 0; b < buckets.length - 1; b++) console.log(`pitch in [${buckets[b]}, ${buckets[b + 1]}): ${rows.filter((r) => r.pitch >= buckets[b]! && r.pitch < buckets[b + 1]!).length} lines`);
console.log('worst 15 lines:');
for (const r of [...rows].sort((a, b) => a.pitch - b.pitch).slice(0, 15)) console.log(`  ${r.id.padEnd(14)} gt ${r.gt} det ${r.det} heads ${r.heads} staves ${r.staves} key ${r.key} pitch ${(100 * r.pitch).toFixed(0)}% meanDiff ${r.meanDiff.toFixed(2)}`);
writeFileSync(`${homedir()}/flute-hero-private/logs/cpms-diag.json`, JSON.stringify(rows));
