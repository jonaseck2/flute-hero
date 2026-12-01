import { describe, expect, it } from 'vitest';
import { unzipFirstScore } from '../../src/entry/zip';

const enc = new TextEncoder();

function crc32(b: Uint8Array): number {
  let c = ~0;
  for (const x of b) {
    c ^= x;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

async function deflateRaw(b: Uint8Array): Promise<Uint8Array> {
  const s = new Blob([b as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

/** A minimal ZIP: local headers, central directory, end record. */
async function buildZip(files: [string, string][], deflate: boolean, declared?: number, rawFill?: number): Promise<Uint8Array> {
  const parts: number[] = [];
  const central: number[] = [];
  const u16 = (n: number) => [n & 255, (n >> 8) & 255];
  const u32 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
  for (const [name, text] of files) {
    const raw = rawFill ? new Uint8Array(rawFill) : enc.encode(text);
    const data = deflate ? await deflateRaw(raw) : raw;
    const nm = [...enc.encode(name)];
    const method = deflate ? 8 : 0;
    const common = [...u16(20), ...u16(0), ...u16(method), ...u16(0), ...u16(0), ...u32(rawFill ? 0 : crc32(raw)), ...u32(data.length), ...u32(declared ?? raw.length), ...u16(nm.length), ...u16(0)];
    const offset = parts.length;
    parts.push(...u32(0x04034b50), ...common, ...nm, ...data);
    central.push(...u32(0x02014b50), ...u16(20), ...common, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset), ...nm);
  }
  const cdOffset = parts.length;
  const end = [...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(central.length), ...u32(cdOffset), ...u16(0)];
  return new Uint8Array([...parts, ...central, ...end]);
}

const container = `<?xml version="1.0"?><container><rootfiles><rootfile full-path="scores/tune.musicxml" media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>`;
const scoreText = '<score-partwise version="4.0"><part-list/></score-partwise>';
const files: [string, string][] = [['mimetype', 'application/vnd.recordare.musicxml'], ['META-INF/container.xml', container], ['scores/other.xml', '<x/>'], ['scores/tune.musicxml', scoreText]];

describe('unzipFirstScore', () => {
  it('reads a stored ZIP through container.xml', async () => {
    expect(await unzipFirstScore(await buildZip(files, false))).toBe(scoreText);
  });
  it('reads a deflated ZIP through container.xml', async () => {
    expect(await unzipFirstScore(await buildZip(files, true))).toBe(scoreText);
  });
  it('returns null for a corrupt file without throwing', async () => {
    expect(await unzipFirstScore(new Uint8Array([80, 75, 3, 4, 1, 2, 3]))).toBeNull();
    const zip = await buildZip(files, true);
    expect(await unzipFirstScore(zip.slice(0, zip.length - 30))).toBeNull();
  });
  it('rejects an entry whose declared size exceeds the cap, quickly', async () => {
    const zip = await buildZip([['bomb.xml', '']], true, 30 * 1024 * 1024, 30 * 1024 * 1024);
    const t = performance.now();
    expect(await unzipFirstScore(zip)).toBeNull();
    expect(performance.now() - t).toBeLessThan(1000);
  });
  it('aborts a stream that inflates past the cap although the header lies', async () => {
    const zip = await buildZip([['bomb.xml', '']], true, 100, 40 * 1024 * 1024);
    const t = performance.now();
    expect(await unzipFirstScore(zip)).toBeNull();
    expect(performance.now() - t).toBeLessThan(3000);
  });
});
