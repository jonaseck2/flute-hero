// Debug helper: write each staff strip of a private photo as PGM with the fitted staff lines drawn grey (128).
// Usage: npx tsx scripts/strip-debug.ts DIR photo y0 y1 OUTDIR
import { readFileSync, writeFileSync } from 'node:fs';
import { findStaves, stripFor } from '../src/scan2/scan';
import { staffLines } from '../src/scan2/pitch';
import { estimateSpacing, STRIP_SPACING } from '../src/scan2/strip';
import { loadModels } from './scan2-models';
const [dir, photo, y0, y1, out] = process.argv.slice(2);
const m = await loadModels();
const [w, h] = readFileSync(`${dir}/${photo}.dim`, 'utf8').trim().split(' ').map(Number);
const full = { w: w!, h: h!, data: new Uint8Array(readFileSync(`${dir}/${photo}.gray`)) };
const { img, staffDets, used } = await findStaves(full, m.staff, { crop: { x0: 0, x1: 1, y0: Number(y0), y1: Number(y1) } });
for (const si of used) {
  const d = staffDets[si]!;
  const box = [d.x0, d.y0, d.x1, d.y1] as [number, number, number, number];
  const sp = estimateSpacing(img, box);
  const { strip, lineBox } = stripFor(img, box, sp);
  const L = staffLines(strip, lineBox, STRIP_SPACING);
  const o = Uint8Array.from(strip.data);
  for (let x = 0; x < strip.w; x += 2) for (let k = 0; k < 5; k++) {
    const y = Math.round(L.bottomAt(x) - k * L.spacingAt(x));
    if (y >= 0 && y < strip.h) o[y * strip.w + x] = 128;
  }
  console.log('staff', si, 'spacing', sp.toFixed(2), 'strip', strip.w, strip.h, 'lineBox', lineBox.map(Math.round).join(','));
  writeFileSync(`${out}/${photo}-s${si}.pgm`, Buffer.concat([Buffer.from(`P5\n${strip.w} ${strip.h}\n255\n`), Buffer.from(o)]));
}
