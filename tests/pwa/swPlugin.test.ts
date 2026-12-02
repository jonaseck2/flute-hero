import { describe, it, expect } from 'vitest';
import { renderSw } from '../../build/swPlugin';

const TEMPLATE = 'const V = "__VERSION__"; const FILES = __PRECACHE__;';
const base = [
  { path: 'index.html', hash: 'aaa' },
  { path: 'assets/main-1.js', hash: 'bbb' },
];

describe('renderSw', () => {
  it('lists the paths sorted and fills the version', () => {
    const { code, version } = renderSw(TEMPLATE, [base[1]!, base[0]!]);
    expect(code).toContain(JSON.stringify(['assets/main-1.js', 'index.html']));
    expect(code).toContain(`"${version}"`);
    expect(code).not.toContain('__PRECACHE__');
    expect(code).not.toContain('__VERSION__');
    expect(version).toMatch(/^[0-9a-f]{12}$/);
  });

  it('gives the same version for the same input in any order', () => {
    expect(renderSw(TEMPLATE, base).version).toBe(renderSw(TEMPLATE, [...base].reverse()).version);
  });

  it('changes the version when one hash changes', () => {
    const changed = [base[0]!, { path: 'assets/main-1.js', hash: 'bbc' }];
    expect(renderSw(TEMPLATE, changed).version).not.toBe(renderSw(TEMPLATE, base).version);
  });

  it('changes the version when one path is added', () => {
    const added = [...base, { path: 'icons/icon.svg', hash: 'ccc' }];
    expect(renderSw(TEMPLATE, added).version).not.toBe(renderSw(TEMPLATE, base).version);
  });
});
