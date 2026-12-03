// Node loader for the spike-2 ONNX models (onnxruntime-node), as Sessions for src/scan2/scan.ts.
// The models are private (~/flute-hero-private/models); they are never in the repo.
import { homedir } from 'node:os';
import * as ort from 'onnxruntime-node';
import type { Session } from '../src/scan2/detect';
import type { Models } from '../src/scan2/scan';
import type { SeqModels } from '../src/scan2/seq';

export const MODEL_DIR = process.env.SCAN_MODELS ?? `${homedir()}/flute-hero-private/models`;

async function session(path: string): Promise<Session> {
  const s = await ort.InferenceSession.create(path, { executionProviders: ['cpu'] });
  // STAFF_IN: the staff detector's input side (a model exported at 960 needs 960); only the staff file reads it.
  const side = path.endsWith('/staff.onnx') && process.env.STAFF_IN ? Number(process.env.STAFF_IN) : undefined;
  return {
    side,
    async run(name: string, input: Float32Array, dims: number[]): Promise<Float32Array> {
      const out = await s.run({ [name]: new ort.Tensor('float32', input, dims) });
      return out[s.outputNames[0]!]!.data as Float32Array;
    },
  };
}

export async function loadSeqModels(dir = MODEL_DIR): Promise<SeqModels> {
  const [staff, seq] = await Promise.all(['staff', 'seq'].map((n) => session(`${dir}/${n}.onnx`)));
  return { staff: staff!, seq: seq! };
}

export async function loadModels(dir = MODEL_DIR): Promise<Models> {
  const [staff, symbol, notetype] = await Promise.all(['staff', 'symbol', 'notetype'].map((n) => session(`${dir}/${n}.onnx`)));
  return { staff: staff!, symbol: symbol!, notetype: notetype! };
}
