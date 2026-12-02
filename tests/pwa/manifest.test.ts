import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';

type Icon = { src: string; sizes: string; type: string; purpose?: string };
const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));

function pngSize(path: string): { w: number; h: number } {
  // Plain Uint8Array calls: they type-check with and without @types/node.
  const b = new Uint8Array(readFileSync(path));
  expect(String.fromCharCode(...b.subarray(1, 4))).toBe('PNG');
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  return { w: v.getUint32(16), h: v.getUint32(20) };
}

describe('web app manifest', () => {
  it('names the app and sets standalone display and colours', () => {
    expect(manifest.name).toBe('Flute Hero');
    expect(manifest.short_name).toBeTruthy();
    expect(manifest.display).toBe('standalone');
    expect(manifest.theme_color).toBe('#12163a');
    expect(manifest.background_color).toBe('#12163a');
  });
  it('uses relative start_url, scope and id', () => {
    for (const k of ['start_url', 'scope', 'id']) expect(manifest[k]).toBe('./');
  });
  it('declares three icons whose files exist at the declared size', () => {
    const icons: Icon[] = manifest.icons;
    expect(icons).toHaveLength(3);
    for (const i of icons) {
      expect(i.src.startsWith('/')).toBe(false);
      const file = `public/${i.src.replace(/^\.\//, '')}`;
      expect(existsSync(file), file).toBe(true);
      const [w, h] = i.sizes.split('x').map(Number);
      expect(pngSize(file)).toEqual({ w, h });
    }
    expect(icons.filter((i) => i.purpose === 'maskable')).toHaveLength(1);
  });
});

describe('index.html', () => {
  const html = readFileSync('index.html', 'utf8');
  it('links the manifest', () => {
    expect(html).toContain('<link rel="manifest" href="manifest.webmanifest">');
  });
  it('requests nothing from Google Fonts', () => {
    expect(html).not.toContain('fonts.googleapis.com');
    expect(html).not.toContain('fonts.gstatic.com');
  });
  it('ships the font and its licence', () => {
    expect(existsSync('src/ui/fonts/bricolage-grotesque-latin.woff2')).toBe(true);
    expect(existsSync('src/ui/fonts/OFL.txt')).toBe(true);
    expect(readFileSync('src/ui/style.css', 'utf8')).toContain("url('./fonts/bricolage-grotesque-latin.woff2')");
  });
});
