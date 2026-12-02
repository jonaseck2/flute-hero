// Parity against the Python reference (scan-train). Fixtures are private (photos): ~/flute-hero-private/fixtures/parity.
// Absent in CI, so every case is skipped there. Generate them with the Python side of the spike.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { estimateSkew } from '../../src/scan2/deskew';
import type { Gray } from '../../src/scan2/image';
import { estimateSpacing, staffStrip, type Box } from '../../src/scan2/strip';

const DIR = `${homedir()}/flute-hero-private/fixtures/parity`;
const HAVE = existsSync(`${DIR}/0.json`);

function gray(base: string): Gray {
  const [w, h] = readFileSync(`${base}.dim`, 'utf8').trim().split(/\s+/).map(Number) as [number, number];
  return { w, h, data: readFileSync(`${base}.gray`) };
}

type Fx = { rot_deg: number; skew_py: number; staff: Box[]; spacing_py: number[]; strips: [number, number][] };
const ids: string[] = [];
if (HAVE) for (let i = 0; existsSync(`${DIR}/${i}.json`); i++) ids.push(String(i));

describe.skipIf(!HAVE)(`parity with Python (fixtures in ${DIR}; skipped when absent)`, () => {
  for (const id of ids) {
    const fx: Fx = JSON.parse(readFileSync(`${DIR}/${id}.json`, 'utf8'));
    it(`${id}: estimateSkew within 0.15 deg of Python`, () => {
      const d = estimateSkew(gray(`${DIR}/${id}.rot`));
      console.log(`parity ${id} skew ts=${d.toFixed(2)} py=${fx.skew_py.toFixed(2)} diff=${Math.abs(d - fx.skew_py).toFixed(3)}`);
      expect(Math.abs(d - fx.skew_py)).toBeLessThanOrEqual(0.15);
    });
    const page = gray(`${DIR}/${id}.page`);
    fx.staff.forEach((box, i) => {
      it(`${id} staff ${i}: spacing within 0.05 px, strip same size and mean |diff| <= 2`, () => {
        const sp = estimateSpacing(page, box);
        const spd = Math.abs(sp - fx.spacing_py[i]!);
        const { strip } = staffStrip(page, box, fx.spacing_py[i]!);
        const ref = gray(`${DIR}/${id}-s${i}.strip`);
        expect([strip.w, strip.h]).toEqual([ref.w, ref.h]);
        let sum = 0;
        for (let k = 0; k < ref.data.length; k++) sum += Math.abs(strip.data[k]! - ref.data[k]!);
        const mean = sum / ref.data.length;
        console.log(`parity ${id} s${i} spacing diff=${spd.toFixed(4)} strip mean|diff|=${mean.toFixed(3)}`);
        expect(spd).toBeLessThanOrEqual(0.05);
        expect(mean).toBeLessThanOrEqual(2);
      });
    });
  }
});
