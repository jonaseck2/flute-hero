// Robustness table for either arm on the private synthetic fixtures (scan-train/make_fixtures.py):
// rotated vs flat pitch, text pages (count = truth +-1), 3-staff systems (top staff only).
// tests/scan2/robust.test.ts guards the detector arm; this prints the same numbers for --engine detector | seq.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { scanSheetDetector } from '../src/scan2/scan';
import { scanSheetSeq } from '../src/scan2/seq';
import { loadModels, loadSeqModels } from './scan2-models';

const argv = process.argv.slice(2);
const ei = argv.indexOf('--engine');
const engine = ei >= 0 ? argv[ei + 1]! : 'detector';
const FIX = `${homedir()}/flute-hero-private/fixtures/robust`;
const m = engine === 'seq' ? await loadSeqModels() : await loadModels();
const scan = (img: Parameters<typeof scanSheetSeq>[0], voices: number) =>
  engine === 'seq' ? scanSheetSeq(img, m as Awaited<ReturnType<typeof loadSeqModels>>, { voicesPerSystem: voices })
    : scanSheetDetector(img, m as Awaited<ReturnType<typeof loadModels>>, { voicesPerSystem: voices });

function pitchAcc(det: number[], gt: number[]): number {
  const n = det.length, k = gt.length;
  const D = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: k + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= k; j++) D[i]![j] = Math.min(D[i - 1]![j]! + 1, D[i]![j - 1]! + 1, D[i - 1]![j - 1]! + (det[i - 1] === gt[j - 1] ? 0 : 1));
  let i = n, j = k, ok = 0;
  while (i > 0 && j > 0) {
    if (D[i]![j] === D[i - 1]![j - 1]! + (det[i - 1] === gt[j - 1] ? 0 : 1)) { ok += +(det[i - 1] === gt[j - 1]); i--; j--; }
    else if (D[i]![j] === D[i - 1]![j]! + 1) i--; else j--;
  }
  return ok / k;
}

async function run(name: string, voices = 1) {
  const [w, h] = readFileSync(`${FIX}/${name}.dim`, 'utf8').trim().split(' ').map(Number);
  const truth = JSON.parse(readFileSync(`${FIX}/${name}.json`, 'utf8')) as { notes: [number | null][] };
  const gt = truth.notes.filter((n) => n[0] !== null).map((n) => n[0]!);
  const res = await scan({ w: w!, h: h!, data: new Uint8Array(readFileSync(`${FIX}/${name}.gray`)) }, voices);
  const det = res.notes.map((x) => x.midi);
  return { n: det.length, gt: gt.length, acc: pitchAcc(det, gt) };
}

let flat = 0, rot = 0, textOk = 0, multiOk = 0;
for (let k = 0; k < 10; k++) {
  const a = await run(`${k}-flat`), b = await run(`${k}-rot`), t = await run(`${k}-text`);
  flat += a.acc / 10; rot += b.acc / 10; textOk += +(Math.abs(t.n - t.gt) <= 1);
  console.log(`page ${k}: flat ${(100 * a.acc).toFixed(1)}% rot ${(100 * b.acc).toFixed(1)}% text ${t.n}/${t.gt}`);
}
for (let k = 0; k < 3; k++) {
  const r = await run(`m${k}`, 3);
  multiOk += +(r.n <= Math.ceil(1.1 * r.gt) && r.acc >= 0.8);
  console.log(`multi m${k}: ${r.n}/${r.gt} ${(100 * r.acc).toFixed(1)}%`);
}
console.log(`engine ${engine}: flat ${(100 * flat).toFixed(1)}% rotated ${(100 * rot).toFixed(1)}%; text ${textOk}/10; multi-voice ${multiOk}/3`);
