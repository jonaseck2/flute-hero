// Spike 2, plan Task 6: robustness of the detector scanner on held-out synthetic pages
// (scan-train/make_fixtures.py). Needs the private models and fixtures; skips without them (CI).
//  - Review Focus 1: pitch accuracy on pages rotated 8 deg with perspective >= flat - 3 points
//  - Review Focus 2: lyrics, chord symbols and pencilled letters do not become notes: count = truth +-1 per page
//  - Review Focus 5: 3-staff systems with voicesPerSystem 3 give only the top staff's notes
// A failing threshold is a finding for the report, not a reason to tune on the family photos.
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { describe, expect, it } from 'vitest';
import { scanSheetDetector, type Models } from '../../src/scan2/scan';

const PRIV = `${homedir()}/flute-hero-private`;
const FIX = `${PRIV}/fixtures/robust`;
const have = existsSync(`${PRIV}/models/symbol.onnx`) && existsSync(`${FIX}/0-flat.gray`);

type Truth = { notes: [number | null, number, boolean][] };
const load = (name: string) => {
  const [w, h] = readFileSync(`${FIX}/${name}.dim`, 'utf8').trim().split(' ').map(Number);
  const truth: Truth = JSON.parse(readFileSync(`${FIX}/${name}.json`, 'utf8'));
  return { img: { w: w!, h: h!, data: new Uint8Array(readFileSync(`${FIX}/${name}.gray`)) }, gt: truth.notes.filter((n) => n[0] !== null).map((n) => n[0]!) };
};

function pitchAcc(det: number[], gt: number[]): number {
  const n = det.length, m = gt.length;
  const D = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i]![j] = Math.min(D[i - 1]![j]! + 1, D[i]![j - 1]! + 1, D[i - 1]![j - 1]! + (det[i - 1] === gt[j - 1] ? 0 : 1));
  let i = n, j = m, ok = 0;
  while (i > 0 && j > 0) {
    if (D[i]![j] === D[i - 1]![j - 1]! + (det[i - 1] === gt[j - 1] ? 0 : 1)) { ok += +(det[i - 1] === gt[j - 1]); i--; j--; }
    else if (D[i]![j] === D[i - 1]![j]! + 1) i--; else j--;
  }
  return ok / m;
}

describe.skipIf(!have)(`detector robustness on synthetic pages (needs ${PRIV}/models and fixtures/robust)`, () => {
  let models: Models;
  const scan = async (name: string, voices = 1) => {
    models ??= await (await import('../../scripts/scan2-models')).loadModels();
    const { img, gt } = load(name);
    const res = await scanSheetDetector(img, models, { voicesPerSystem: voices });
    return { det: res.notes.map((x) => x.midi), gt };
  };

  // Plan target: rotated within 3 points of flat. NOT MET (spike 2 report): flat 100%, rotated 86.5% after the
  // line-model fixes (66.7% before). This guards the measured level so a regression shows; the gap is a finding.
  const ROTATED_FLOOR_GAP = 15;
  it('Review Focus 1: rotated 8 deg with perspective stays within 15 points of flat (target 3: not met)', async () => {
    let flat = 0, rot = 0;
    for (let k = 0; k < 10; k++) {
      const a = await scan(`${k}-flat`), b = await scan(`${k}-rot`);
      const pa = pitchAcc(a.det, a.gt), pb = pitchAcc(b.det, b.gt);
      console.log(`ROBUST page ${k}: flat ${a.det.length}/${a.gt.length} ${(100 * pa).toFixed(1)}%  rot ${b.det.length}/${b.gt.length} ${(100 * pb).toFixed(1)}%`);
      flat += pa / 10; rot += pb / 10;
    }
    console.log(`ROBUST pitch flat ${(100 * flat).toFixed(1)}% rotated ${(100 * rot).toFixed(1)}%`);
    expect(100 * rot).toBeGreaterThanOrEqual(100 * flat - ROTATED_FLOOR_GAP);
  }, 900_000);

  it('Review Focus 2: lyrics, chords and pencil letters add no notes (count = truth +-1)', async () => {
    const off: string[] = [];
    for (let k = 0; k < 10; k++) {
      const r = await scan(`${k}-text`);
      console.log(`ROBUST text ${k}: detected ${r.det.length} truth ${r.gt.length} pitch ${(100 * pitchAcc(r.det, r.gt)).toFixed(1)}%`);
      if (Math.abs(r.det.length - r.gt.length) > 1) off.push(`${k}: ${r.det.length} vs ${r.gt.length}`);
    }
    expect(off).toEqual([]);
  }, 900_000);

  it('Review Focus 5: 3-staff systems with voicesPerSystem 3 give the top staff only', async () => {
    for (let k = 0; k < 3; k++) {
      const r = await scan(`m${k}`, 3);
      const acc = pitchAcc(r.det, r.gt);
      console.log(`ROBUST multi m${k}: detected ${r.det.length} truth ${r.gt.length} pitch ${(100 * acc).toFixed(1)}%`);
      expect(r.det.length).toBeLessThanOrEqual(Math.ceil(1.1 * r.gt.length));   // not 3 staves' worth
      expect(acc).toBeGreaterThanOrEqual(0.8);                                     // and the right staff
    }
  }, 900_000);
});
