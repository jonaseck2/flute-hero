// Debug helper: per-staff pitch differences (detected - truth) on private robustness fixtures, by note order.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { scanSheetDetector, type DetectorDebug } from '../src/scan2/scan';
import { loadModels } from './scan2-models';
const FIX = `${homedir()}/flute-hero-private/fixtures/robust`;
const m = await loadModels();
for (const name of process.argv.slice(2)) {
  const [w, h] = readFileSync(`${FIX}/${name}.dim`, 'utf8').trim().split(' ').map(Number);
  const img = { w: w!, h: h!, data: new Uint8Array(readFileSync(`${FIX}/${name}.gray`)) };
  const truth = JSON.parse(readFileSync(`${FIX}/${name}.json`, 'utf8'));
  const gt: number[] = truth.notes.filter((n: [number | null]) => n[0] !== null).map((n: [number]) => n[0]);
  const dbg = {} as DetectorDebug;
  const res = await scanSheetDetector(img, m, {}, dbg);
  console.log(name, 'skew', dbg.skewDeg.toFixed(2), 'key', res.keySig, 'truth key', truth.key ?? '?', 'staves', dbg.staves.length);
  const byStaff = new Map<number, number[]>();
  res.notes.forEach((n, i) => { const l = byStaff.get(n.staff) ?? []; l.push(n.midi - (gt[i] ?? NaN)); byStaff.set(n.staff, l); });
  for (const [s, d] of byStaff) console.log('   staff', s, d.join(' '));
}
