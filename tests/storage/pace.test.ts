import { describe, expect, it } from 'vitest';
import { createStore } from '../../src/storage/store';

function fake(init?: string): Storage {
  const m = new Map<string, string>();
  if (init !== undefined) m.set('flute-hero.v1', init);
  return { get length() { return m.size; }, clear: () => m.clear(), getItem: (k) => m.get(k) ?? null, key: () => null, removeItem: (k) => { m.delete(k); }, setItem: (k, v) => { m.set(k, v); } };
}

describe('pace', () => {
  it('is null until set, persists per song and level, and rejects out-of-range values', () => {
    const st = fake();
    const s = createStore(st);
    expect(s.getPace('a', 'easy')).toBeNull();
    s.setPace('a', 'easy', 1.25);
    s.setPace('a', 'hard', 9);
    expect(s.getPace('a', 'hard')).toBeNull();
    expect(createStore(st).getPace('a', 'easy')).toBe(1.25);
    expect(createStore(st).getPace('a', 'medium')).toBeNull();
  });
  it('a malformed value loads as empty', () => {
    for (const bad of ['"x"', '[1]', '7', 'null', '{"a:easy":"fast","b:easy":3,"c:easy":0.2}']) {
      const s = createStore(fake(`{"pace":${bad}}`));
      for (const id of ['a', 'b', 'c']) expect(s.getPace(id, 'easy')).toBeNull();
    }
  });
  it('deleting a song drops its pace', () => {
    const s = createStore(fake());
    s.setPace('x', 'easy', 1);
    s.deleteSong('x');
    expect(s.getPace('x', 'easy')).toBeNull();
  });
});
