// v2 plan Task 3: what the app sees. Runs the sequence arm on WHOLE photos (no crop, as the in-app scanner does)
// and prints, per photo, every staff found: box, height, notes read and the staff detector's score.
// With --truth FILE (JSON {photo: musicStaffCount}) it also prints found vs true music staves.
// With --previews DIR it writes a downscaled PGM per photo with the boxes drawn (for counting by eye; private:
// write them to the session scratchpad only and delete them after).
// Usage: npx tsx scripts/fullpage-staves.ts <dir with <id>.gray + <id>.dim> [--truth f.json] [--previews DIR]
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Gray } from '../src/scan2/image';

const argv = process.argv.slice(2);
const opt = (name: string): string | undefined => { const i = argv.indexOf(name); return i >= 0 ? argv.splice(i, 2)[1] : undefined; };
const truthFile = opt('--truth');
const previews = opt('--previews');
const dir = argv[0]!;
const truth: Record<string, number> = truthFile ? JSON.parse(readFileSync(truthFile, 'utf8')) : {};

const { loadSeqModels } = await import('./scan2-models');
const { scanSheetSeq } = await import('../src/scan2/seq');
const { scanStaves } = await import('../src/scan2/toSong');
const models = await loadSeqModels();

const photos = readdirSync(dir).filter((f) => f.endsWith('.gray')).map((f) => f.slice(0, -5)).sort();
let found = 0, music = 0, extra = 0, missed = 0;
for (const p of photos) {
  const [w, h] = readFileSync(`${dir}/${p}.dim`, 'utf8').trim().split(' ').map(Number);
  const img: Gray = { w: w!, h: h!, data: new Uint8Array(readFileSync(`${dir}/${p}.gray`)) };
  const res = await scanSheetSeq(img, models, { staffIn: Number(process.env.STAFF_IN ?? 640) });
  const counts = new Map(scanStaves(res.tokens).map((s) => [s.staff, s.notes]));
  const rows = res.staves.map((s, i) => {
    const y = Math.round(s.pts[0]!.y), d = s.pts[0]!.d;
    return `#${i} y${y} x${Math.round(s.x0)}-${Math.round(s.x1)} d${d.toFixed(1)} n${counts.get(i) ?? 0}`;
  });
  const withNotes = res.staves.filter((_, i) => (counts.get(i) ?? 0) > 0).length;
  const t = truth[p];
  if (t !== undefined) { found += withNotes; music += t; extra += Math.max(0, withNotes - t); missed += Math.max(0, t - withNotes); }
  console.log(`${p} ${w}x${h} staves ${res.staves.length} with-notes ${withNotes}${t !== undefined ? ` truth ${t}` : ''}\n  ${rows.join('\n  ')}`);
  if (previews) {
    const k = Math.max(1, Math.ceil(Math.max(w!, h!) / 1000));
    const pw = Math.floor(w! / k), ph = Math.floor(h! / k);
    const px = new Uint8Array(pw * ph);
    for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) px[y * pw + x] = img.data[y * k * w! + x * k]! * 0.6 + 100;
    res.staves.forEach((s) => {
      const x0 = Math.max(0, Math.floor(s.x0 / k)), x1 = Math.min(pw - 1, Math.floor(s.x1 / k));
      const y0 = Math.max(0, Math.floor(s.pts[0]!.y / k)), y1 = Math.min(ph - 1, Math.floor((s.pts[0]!.y + 4 * s.pts[0]!.d) / k));
      for (let x = x0; x <= x1; x++) { px[y0 * pw + x] = 0; px[y1 * pw + x] = 0; }
      for (let y = y0; y <= y1; y++) { px[y * pw + x0] = 0; px[y * pw + x1] = 0; }
    });
    writeFileSync(`${previews}/${p}.pgm`, Buffer.concat([Buffer.from(`P5\n${pw} ${ph}\n255\n`), Buffer.from(px)]));
  }
}
if (truthFile) console.log(`TOTAL music staves ${music}, found with notes ${found}, extra ${extra}, missed ${missed}`);
