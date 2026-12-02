// Debug helper: staff boxes the detector finds on a private fixture (name relative to fixtures/robust).
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { findStaves } from '../src/scan2/scan';
import { loadModels } from './scan2-models';
const FIX = `${homedir()}/flute-hero-private/fixtures/robust`;
const m = await loadModels();
for (const name of process.argv.slice(2)) {
  const [w, h] = readFileSync(`${FIX}/${name}.dim`, 'utf8').trim().split(' ').map(Number);
  const img = { w: w!, h: h!, data: new Uint8Array(readFileSync(`${FIX}/${name}.gray`)) };
  const r = await findStaves(img, m.staff);
  console.log(name, `${w}x${h}`, `work ${r.img.w}x${r.img.h}`, 'skew', r.deg.toFixed(2));
  for (const d of r.staffDets) console.log('   ', [d.x0, d.y0, d.x1, d.y1].map((v) => v.toFixed(0)).join(' '), d.score.toFixed(2));
}
