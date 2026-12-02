// Debug helper: the first symbols of each staff (where clef, key and time signature sit) on private photos.
// Usage: npx tsx scripts/key-debug.ts DIR photo:y0:y1[:voices] ...
import { readFileSync } from 'node:fs';
import { SYMBOL_CLASSES } from '../src/scan2/classes';
import { scanSheetDetector, type DetectorDebug } from '../src/scan2/scan';
import { loadModels } from './scan2-models';
const m = await loadModels();
const [dir, ...cases] = process.argv.slice(2);
for (const c of cases) {
  const [photo, y0, y1, v] = c.split(':');
  const [w, h] = readFileSync(`${dir}/${photo}.dim`, 'utf8').trim().split(' ').map(Number);
  const img = { w: w!, h: h!, data: new Uint8Array(readFileSync(`${dir}/${photo}.gray`)) };
  const dbg = {} as DetectorDebug;
  const res = await scanSheetDetector(img, m, { crop: { x0: 0, x1: 1, y0: Number(y0), y1: Number(y1) }, voicesPerSystem: Number(v ?? 1) }, dbg);
  console.log(photo, 'key', res.keySig);
  for (const s of dbg.symbols) {
    const first = [...s.dets].sort((a, b) => a.x0 - b.x0).slice(0, 7);
    console.log('  staff', s.staff, first.map((d) => `${SYMBOL_CLASSES[d.cls]!.replace('notehead', 'h').replace('accidental', 'a')}@${Math.round((d.x0 + d.x1) / 2)},${Math.round((d.y0 + d.y1) / 2)}:${d.score.toFixed(2)}`).join(' '));
  }
}
