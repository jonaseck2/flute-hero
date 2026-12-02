// Debug helper: symbol detections per staff on a private robustness fixture (strip coordinates).
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { SYMBOL_CLASSES } from '../src/scan2/classes';
import { scanSheetDetector, type DetectorDebug } from '../src/scan2/scan';
import { loadModels } from './scan2-models';
const FIX = `${homedir()}/flute-hero-private/fixtures/robust`;
const m = await loadModels();
for (const name of process.argv.slice(2)) {
  const [w, h] = readFileSync(`${FIX}/${name}.dim`, 'utf8').trim().split(' ').map(Number);
  const img = { w: w!, h: h!, data: new Uint8Array(readFileSync(`${FIX}/${name}.gray`)) };
  const dbg = {} as DetectorDebug;
  const res = await scanSheetDetector(img, m, {}, dbg);
  console.log(name, 'notes', res.notes.length, 'staves', dbg.staves.map((d) => [d.x0, d.y0, d.x1, d.y1].map(Math.round).join(',')).join(' | '));
  for (const s of dbg.symbols) {
    const xs = s.dets.map((d) => `${SYMBOL_CLASSES[d.cls]!.replace('notehead', 'h').replace('accidental', 'a')}@${Math.round((d.x0 + d.x1) / 2)},${Math.round((d.y0 + d.y1) / 2)}`).sort((a, b) => Number(a.split('@')[1]!.split(',')[0]) - Number(b.split('@')[1]!.split(',')[0]));
    console.log('  staff', s.staff, s.dets.length, xs.join(' '));
  }
}
