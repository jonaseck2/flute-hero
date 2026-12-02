// Spike 2 browser timing (plan Task 7): the full detector scanner on one 3000x4000 page in onnxruntime-web.
// window.runTiming(ep) loads /models/{staff,symbol,notetype}.onnx and /page.{gray,dim} (served by the
// Playwright route handlers in e2e/scan-timing.spec.ts), times every model call and the whole scan.
import * as ort from 'onnxruntime-web';
import type { Session } from './detect';
import { resizeLinear } from './image';
import { scanSheetDetector } from './scan';
import { scanSheetSeq } from './seq';

const NAMES = ['staff', 'symbol', 'notetype'] as const;

async function session(buf: ArrayBuffer, ep: string, times: Record<string, number[]>, key: string): Promise<Session> {
  const s = await ort.InferenceSession.create(buf, { executionProviders: [ep] });
  return {
    async run(name: string, input: Float32Array, dims: number[]): Promise<Float32Array> {
      const t0 = performance.now();
      const out = await s.run({ [name]: new ort.Tensor('float32', input, dims) });
      (times[key] ??= []).push(performance.now() - t0);
      return out[s.outputNames[0]!]!.data as Float32Array;
    },
  };
}

async function runTiming(ep: 'wasm' | 'webgpu', suffix = '') {
  ort.env.wasm.wasmPaths = '/ort/';
  ort.env.wasm.numThreads = 1;      // threads need cross-origin isolation; a phone page may not have it either
  // suffix '.mixed': fp32 staff detector (int8 moved staves), int8 symbol and note type (no CPMS loss)
  // suffix '.seq': the sequence arm, fp32 staff detector + CRNN (seq.onnx)
  const seqArm = suffix === '.seq';
  const names: readonly string[] = seqArm ? ['staff', 'seq'] : NAMES;
  const file = (n: string) => (suffix === '.mixed' ? (n === 'staff' ? '' : '.int8') : seqArm ? '' : suffix);
  const bufs = await Promise.all(names.map((n) => fetch(`/models/${n}${file(n)}.onnx`).then((r) => r.arrayBuffer())));
  const times: Record<string, number[]> = {};
  const t0 = performance.now();
  const sess = await Promise.all(bufs.map((b, i) => session(b, ep, times, names[i]!)));
  const loadMs = performance.now() - t0;
  const [w, h] = (await (await fetch('/page.dim')).text()).trim().split(' ').map(Number);
  const data = new Uint8Array(await (await fetch('/page.gray')).arrayBuffer());
  const photo = resizeLinear({ w: w!, h: h!, data }, 3000, 4000);
  const t1 = performance.now();
  const res = seqArm
    ? await scanSheetSeq(photo, { staff: sess[0]!, seq: sess[1]! })
    : await scanSheetDetector(photo, { staff: sess[0]!, symbol: sess[1]!, notetype: sess[2]! });
  const totalMs = performance.now() - t1;
  const perModel = Object.fromEntries(names.map((n) => [n, { calls: times[n]?.length ?? 0, ms: (times[n] ?? []).reduce((a, b) => a + b, 0) }]));
  const modelMs = Object.values(perModel).reduce((a, m) => a + m.ms, 0);
  return {
    ep, suffix, loadMs, totalMs, perModel, otherMs: totalMs - modelMs, notes: res.notes.length,
    sizes: Object.fromEntries(names.map((n, i) => [n, bufs[i]!.byteLength])),
  };
}

(window as unknown as { runTiming: typeof runTiming }).runTiming = runTiming;
document.getElementById('out')!.textContent = 'ready';
