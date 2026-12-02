// npm run icons — renders public/icons/icon.svg to the three PNGs the manifest declares.
// The maskable icon draws the glyph at 70% inside the 80% safe zone so a round mask never clips it.
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const svg = readFileSync('public/icons/icon.svg', 'utf8');
const targets = [
  { file: 'public/icons/icon-192.png', size: 192, scale: 1 },
  { file: 'public/icons/icon-512.png', size: 512, scale: 1 },
  { file: 'public/icons/icon-maskable-512.png', size: 512, scale: 0.7 },
];

const browser = await chromium.launch();
for (const t of targets) {
  const page = await browser.newPage({ viewport: { width: t.size, height: t.size } });
  const inner = svg.replace(/<svg[^>]*>/, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">');
  const body = t.scale === 1
    ? inner
    : `<div style="width:100%;height:100%;background:#12163a;display:grid;place-items:center">` +
      `<div style="width:${t.scale * 100}%;height:${t.scale * 100}%">${inner}</div></div>`;
  await page.setContent(`<body style="margin:0;background:#12163a;width:${t.size}px;height:${t.size}px">${body}</body>`);
  writeFileSync(t.file, await page.screenshot({ type: 'png' }));
  await page.close();
}
await browser.close();
console.log('wrote', targets.map((t) => t.file).join(', '));
