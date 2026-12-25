import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

export type PrecacheFile = { path: string; hash: string };

/** Fills the worker template. The version is the first 12 hex digits of a SHA-256 over sorted `path:hash` lines. */
export function renderSw(template: string, files: PrecacheFile[]): { code: string; version: string } {
  const sorted = [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const version = createHash('sha256').update(sorted.map((f) => `${f.path}:${f.hash}`).join('\n')).digest('hex').slice(0, 12);
  const code = template
    .replace('__PRECACHE__', () => JSON.stringify(sorted.map((f) => f.path)))
    .replace('__VERSION__', () => version);
  return { code, version };
}

const SKIP = new Set(['sw.js', 'pitch-test.html', 'poly-test.html', 'name-that-tune.html', 'scan-timing.html', 'piano-test.html']);
/** The scanner's onnxruntime wasm (42 MB) and models: fetched and cached on first scan, not on install. */
const ON_USE = /\.(wasm|onnx)$/;

function walk(dir: string, rel = ''): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const r = rel ? `${rel}/${name}` : name;
    if (statSync(join(dir, name)).isDirectory()) out.push(...walk(join(dir, name), r));
    else if (!SKIP.has(r) && !ON_USE.test(r)) out.push(r);
  }
  return out;
}

/** After a production build, writes `dist/sw.js` from `src/sw.template.js` with the file list and a content hash. */
export function swPlugin(): Plugin {
  let root = '';
  let outDir = 'dist';
  let isBuild = false;
  return {
    name: 'flute-hero-sw',
    apply: 'build',
    configResolved(config) {
      root = config.root;
      outDir = config.build.outDir;
      isBuild = config.command === 'build';
    },
    closeBundle() {
      if (!isBuild) return;
      const dist = join(root, outDir);
      const files = walk(dist).map((path) => ({
        path,
        hash: createHash('sha256').update(readFileSync(join(dist, path))).digest('hex'),
      }));
      const template = readFileSync(join(root, 'src/sw.template.js'), 'utf8');
      writeFileSync(join(dist, 'sw.js'), renderSw(template, files).code);
    },
  };
}
