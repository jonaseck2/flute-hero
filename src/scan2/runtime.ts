// The scanner in the browser. Only ever loaded with import(), so the game's bundle never carries
// onnxruntime-web. Models come from ./models/ on the app's own origin (fetched from the GitHub release
// at deploy time); the photo is read on the device and never sent anywhere.
import * as ort from 'onnxruntime-web/wasm';
import type { Session } from './detect';
import type { Gray } from './image';
import { scanSheetSeq } from './seq';
import type { ScanToken } from './toSong';

export type ScanProgress = { phase: 'download'; loaded: number; total: number } | { phase: 'read' };
type Models = { staff: Session; seq: Session };

/** Largest side the photo is read at: a phone camera's native 4032. */
export const MAX_SIDE = 4032;
const MODEL_FILES = ['staff', 'seq'] as const;
let loading: Promise<Models> | null = null;

async function download(onProgress: (p: ScanProgress) => void): Promise<ArrayBuffer[]> {
  const res = await Promise.all(MODEL_FILES.map((n) => fetch(`./models/${n}.onnx`)));
  for (const r of res) if (!r.ok || !r.body) throw new Error(`model ${r.url}: ${r.status}`);
  const total = res.reduce((a, r) => a + Number(r.headers.get('content-length') ?? 0), 0);
  let loaded = 0;
  return Promise.all(res.map(async (r) => {
    const parts: Uint8Array[] = [];
    const reader = r.body!.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      loaded += value.byteLength;
      onProgress({ phase: 'download', loaded, total: Math.max(total, loaded) });
    }
    const out = new Uint8Array(parts.reduce((a, p) => a + p.byteLength, 0));
    let o = 0;
    for (const p of parts) { out.set(p, o); o += p.byteLength; }
    return out.buffer;
  }));
}

async function session(buf: ArrayBuffer): Promise<Session> {
  const s = await ort.InferenceSession.create(buf, { executionProviders: ['wasm'] });
  return {
    async run(name: string, input: Float32Array, dims: number[]): Promise<Float32Array> {
      const out = await s.run({ [name]: new ort.Tensor('float32', input, dims) });
      return out[s.outputNames[0]!]!.data as Float32Array;
    },
  };
}

function models(onProgress: (p: ScanProgress) => void): Promise<Models> {
  loading ??= (async () => {
    ort.env.wasm.numThreads = 1;   // threads need cross-origin isolation, which GitHub Pages does not give
    const [staff, seq] = await Promise.all((await download(onProgress)).map(session));
    return { staff: staff!, seq: seq! };
  })();
  loading.catch(() => { loading = null; });   // a failed download may be retried
  return loading;
}

/** Luma of an RGBA image, as cv2's grayscale conversion (0.299 R + 0.587 G + 0.114 B). */
export function toGray(rgba: Uint8ClampedArray, w: number, h: number): Gray {
  const data = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) data[i] = Math.round(0.299 * rgba[4 * i]! + 0.587 * rgba[4 * i + 1]! + 0.114 * rgba[4 * i + 2]!);
  return { w, h, data };
}

async function decode(file: Blob): Promise<Gray> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return toGray(ctx.getImageData(0, 0, w, h).data, w, h);
}

/** Reads a photo of a sheet into the sequence arm's tokens, staff by staff in reading order. */
export async function scanPhoto(file: Blob, onProgress: (p: ScanProgress) => void): Promise<ScanToken[]> {
  const [m, gray] = await Promise.all([models(onProgress), decode(file)]);
  onProgress({ phase: 'read' });
  return (await scanSheetSeq(gray, m)).tokens;
}
