import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync, readdirSync } from 'node:fs';

// Runs against the built output. The gate runs `test` before `build`, so skip with a message when dist is absent.
const built = existsSync('dist/sw.js');
if (!built) console.warn('dist.test.ts skipped: dist/sw.js is absent. Run `npm run build` first.');

describe.skipIf(!built)('built service worker', () => {
  const sw = built ? readFileSync('dist/sw.js', 'utf8') : '';
  const assets = built ? readdirSync('dist/assets') : [];

  it('has no unfilled placeholders', () => {
    expect(sw).not.toContain('__PRECACHE__');
    expect(sw).not.toContain('__VERSION__');
  });

  it('precaches the page, the hashed JS, CSS and font', () => {
    expect(sw).toContain('"index.html"');
    for (const ext of ['.js', '.css', '.woff2']) {
      const file = assets.find((f) => f.endsWith(ext) && !f.startsWith('pitch-test') && !f.startsWith('poly-test') && !f.startsWith('name-that-tune'));
      expect(file, `an asset ending ${ext}`).toBeTruthy();
      expect(sw).toContain(`"assets/${file}"`);
    }
  });

  it('precaches past the HTTP cache, so a deploy never stores the previous index.html', () => {
    expect(sw).toContain("cache: 'reload'");
  });

  it('keeps the scanner runtime and models out of the install download', () => {
    // onnxruntime wasm is 14 + 28 MB: a phone would download it on install. The scanner fetches it on first use.
    const listed = JSON.parse(sw.match(/const FILES = (\[.*?\]);/s)![1]!) as string[];
    expect(listed.filter((f) => /\.(wasm|onnx)$/.test(f))).toEqual([]);
    expect(listed).not.toContain('scan-timing.html');
    expect(sw).toMatch(/\\\.\(wasm\|onnx\)\$/);
  });

  it('omits the test pages', () => {
    expect(sw).not.toContain('pitch-test.html');
    expect(sw).not.toContain('poly-test.html');
    expect(sw).not.toContain('name-that-tune.html');
    expect(sw).not.toContain('piano-test.html');
  });

  it('uses no absolute URL in the entry files', () => {
    for (const f of ['dist/index.html', 'dist/manifest.webmanifest', 'dist/sw.js']) {
      const text = readFileSync(f, 'utf8');
      expect(text, f).not.toMatch(/href="\//);
      expect(text, f).not.toMatch(/src="\//);
      expect(text, f).not.toMatch(/url\(\//);
    }
  });
});
