// Spike 2 (sheet scan) browser timing, plan Task 7: the three ONNX models in onnxruntime-web (WASM, then
// WebGPU if available) on one 3000x4000 page. Prints ms per model and in total, plus the file sizes.
// The models and the page are private (~/flute-hero-private); they are served by route, never built in.
// Skips when they are absent (CI).
import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';

const PRIV = `${homedir()}/flute-hero-private`;
const MODELS = process.env.SCAN_MODELS ?? `${PRIV}/models`;
const PAGE = `${PRIV}/fixtures/robust/0-rot`;
const ORT = 'node_modules/onnxruntime-web/dist';
const last = (u: string) => new URL(u).pathname.split('/').pop()!;

test.skip(!existsSync(`${MODELS}/symbol.onnx`) || !existsSync(`${PAGE}.gray`), 'private models or fixture page absent');

test('scan timing: staff, symbol and note-type models in onnxruntime-web on a 3000x4000 page', async ({ page }) => {
  test.setTimeout(900_000);
  await page.route('**/models/*.onnx', (r) => r.fulfill({ path: `${MODELS}/${last(r.request().url())}` }));
  await page.route('**/ort/*', (r) => {
    const f = last(r.request().url());
    return r.fulfill({ path: `${ORT}/${f}`, contentType: f.endsWith('.wasm') ? 'application/wasm' : 'text/javascript' });
  });
  await page.route('**/page.gray', (r) => r.fulfill({ path: `${PAGE}.gray` }));
  await page.route('**/page.dim', (r) => r.fulfill({ path: `${PAGE}.dim` }));
  await page.goto('/scan-timing.html');
  await expect(page.locator('#out')).toHaveText('ready');
  const variants: [string, string][] = [['wasm', ''], ['webgpu', '']];
  if (existsSync(`${MODELS}/symbol.int8.onnx`)) variants.push(['wasm', '.int8'], ['wasm', '.mixed']);
  if (existsSync(`${MODELS}/seq.onnx`)) variants.push(['wasm', '.seq']);
  for (const [ep, suffix] of variants) {
    const rep = await page.evaluate(
      ([e, s]) => (window as unknown as { runTiming: (e: string, s: string) => Promise<unknown> }).runTiming(e, s).catch((err: Error) => ({ ep: e, suffix: s, error: String(err) })),
      [ep, suffix] as const,
    );
    console.log(`SCAN-TIMING ${JSON.stringify(rep)}`);
    if (ep === 'wasm' && suffix === '') expect((rep as { totalMs: number }).totalMs).toBeGreaterThan(0);
  }
});
