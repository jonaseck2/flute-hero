import { describe, expect, it } from 'vitest';
import { SEQ_VOCAB, greedyCtc, tokenBeats } from '../../src/scan2/seq';

describe('sequence arm decoding (twin of scan-train/seq_tokens.py)', () => {
  it('has the Python vocabulary order: the ONNX output index depends on it', () => {
    // same anchors as scan-train/tests/test_seq_tokens.py::test_vocab_anchors
    expect(SEQ_VOCAB.length).toBe(371);
    expect([SEQ_VOCAB[0], SEQ_VOCAB[1], SEQ_VOCAB[2], SEQ_VOCAB[11], SEQ_VOCAB[370]]).toEqual(['bar', 'r_whole', 'r_whole.', 'n55_whole', 'n90_sixteenth.']);
  });
  it('greedy CTC merges repeats and drops blanks', () => {
    const V = SEQ_VOCAB.length + 1;
    const steps = [0, 12, 12, 0, 12, 1, 1, 0];          // blank, n55_whole x2, blank, n55_whole, bar x2, blank
    const lp = new Float32Array(steps.length * V).fill(-20);
    steps.forEach((c, t) => { lp[t * V + c] = 0; });
    expect(greedyCtc(lp, steps.length).map((o) => o.tok)).toEqual(['n55_whole', 'n55_whole', 'bar']);
  });
  it('gives beats with dots', () => {
    expect([tokenBeats('n67_half.'), tokenBeats('n69_eighth'), tokenBeats('n71_sixteenth.')]).toEqual([3, 0.5, 0.375]);
  });
});
