import { describe, expect, it } from 'vitest';
import { prune } from '../../src/concert/prune';
import type { Performance } from '../../src/concert/store';

const MB = 2 ** 20;
const perf = (id: string, songId: string, createdAt: number, bytes = MB): Performance => ({
  id, songId, createdAt, durationS: 10, mime: 'audio/webm', bytes, level: 'easy', tempo: 1, transpose: 0, timeline: [],
});

describe('prune', () => {
  it('keeps nothing to delete under the limits', () => {
    expect(prune([perf('a', 's', 1), perf('b', 's', 2)])).toEqual([]);
  });
  it('keeps the 5 newest per song, oldest first', () => {
    const all = [1, 2, 3, 4, 5, 6, 7].map((i) => perf(`s${i}`, 's', i));
    all.push(perf('t1', 't', 0));
    expect(prune(all)).toEqual(['s1', 's2']);
  });
  it('deletes the oldest across songs while the total is over the cap', () => {
    const all = [perf('a', 'x', 1, 60 * MB), perf('b', 'y', 2, 30 * MB), perf('c', 'x', 3, 30 * MB), perf('d', 'y', 4, 30 * MB)];
    // 150 MB total, cap 100 MB: a goes (90 MB left).
    expect(prune(all)).toEqual(['a']);
  });
  it('keeps the newest even when it alone is over the cap', () => {
    const all = [perf('a', 'x', 1, 10 * MB), perf('b', 'y', 2, 150 * MB)];
    expect(prune(all)).toEqual(['a']);
    expect(prune([perf('only', 'x', 1, 150 * MB)])).toEqual([]);
  });
  it('does not mutate its input', () => {
    const all = [perf('b', 'x', 2), perf('a', 'x', 1)];
    prune(all, 1);
    expect(all.map((p) => p.id)).toEqual(['b', 'a']);
  });
});
