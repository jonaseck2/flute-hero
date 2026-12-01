type Entry = { name: string; method: number; size: number; usize: number; offset: number };

const u16 = (b: Uint8Array, i: number): number => {
  if (i + 2 > b.length) throw new Error('eof');
  return b[i]! | (b[i + 1]! << 8);
};
const u32 = (b: Uint8Array, i: number): number => (u16(b, i) | (u16(b, i + 2) << 16)) >>> 0;
/** Largest decompressed entry accepted; a zip bomb stops here. */
export const MAX_INFLATED = 20 * 1024 * 1024;
const text = (b: Uint8Array): string => new TextDecoder().decode(b);

function entries(b: Uint8Array): Entry[] {
  // The end-of-central-directory record sits in the last 22 + 65535 bytes.
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 0xffff); i--) {
    if (u32(b, i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('no end record');
  const count = u16(b, eocd + 10);
  let p = u32(b, eocd + 16);
  const out: Entry[] = [];
  for (let k = 0; k < count; k++) {
    if (u32(b, p) !== 0x02014b50) throw new Error('bad central header');
    const nameLen = u16(b, p + 28);
    const name = text(b.subarray(p + 46, p + 46 + nameLen));
    out.push({ name, method: u16(b, p + 10), size: u32(b, p + 20), usize: u32(b, p + 24), offset: u32(b, p + 42) });
    p += 46 + nameLen + u16(b, p + 30) + u16(b, p + 32);
  }
  return out;
}

async function inflate(b: Uint8Array, e: Entry): Promise<string> {
  if (u32(b, e.offset) !== 0x04034b50) throw new Error('bad local header');
  const start = e.offset + 30 + u16(b, e.offset + 26) + u16(b, e.offset + 28);
  if (e.usize > MAX_INFLATED) throw new Error('too large');
  if (start + e.size > b.length) throw new Error('truncated');
  const data = b.slice(start, start + e.size);
  if (e.method === 0) return text(data);
  if (e.method !== 8) throw new Error('unsupported method');
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MAX_INFLATED) {
      await reader.cancel().catch(() => undefined);
      throw new Error('too large');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return text(out);
}

/**
 * The score inside a compressed MusicXML file (.mxl): the rootfile named by
 * META-INF/container.xml, else the first .xml or .musicxml outside META-INF. Null when corrupt.
 */
export async function unzipFirstScore(bytes: Uint8Array): Promise<string | null> {
  try {
    const list = entries(bytes);
    const container = list.find((e) => e.name === 'META-INF/container.xml');
    let path: string | undefined;
    if (container) path = /<rootfile\b[^>]*\bfull-path\s*=\s*["']([^"']+)["']/.exec(await inflate(bytes, container))?.[1];
    const target = list.find((e) => e.name === path) ??
      list.find((e) => !e.name.startsWith('META-INF/') && /\.(musicxml|xml)$/i.test(e.name));
    return target ? await inflate(bytes, target) : null;
  } catch {
    return null;
  }
}
