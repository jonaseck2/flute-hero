import { describe, it, expect } from 'vitest';
import { createStore } from '../src/storage/store';
import { currentInstrument, FEATURES, isOn, type FeatureId } from '../src/features';
import { levelLook } from '../src/ui/playModel';

function fake(init?: string): Storage {
  const m = new Map<string, string>();
  if (init !== undefined) m.set('flute-hero.v1', init);
  return {
    get length() { return m.size; },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => { m.delete(k); },
    setItem: (k, v) => { m.set(k, v); },
  };
}
const IDS: FeatureId[] = ['staff', 'legend', 'tone', 'drills', 'weeklyGoal', 'themes', 'leaderboard', 'instruments',
  'songEntry', 'goals', 'phrases', 'transpose', 'marchDrills', 'concert', 'fifeDrum', 'progression',
  'easyVersion', 'playTogether', 'duetParts', 'secondHarmony', 'followTempo', 'install', 'tuner', 'sheetScan', 'waitGrip', 'piano'];
const OFF = new Set<FeatureId>(['fifeDrum']);

describe('features', () => {
  it('registers the ids, all on by default except fifeDrum, each with label and help', () => {
    expect(FEATURES.map((f) => f.id)).toEqual(IDS);
    for (const f of FEATURES) {
      expect(f.default).toBe(!OFF.has(f.id));
      expect(f.label.length).toBeGreaterThan(0);
      expect(f.help.length).toBeGreaterThan(0);
    }
    const s = createStore(null);
    for (const id of IDS) expect(isOn(s, id)).toBe(!OFF.has(id));
  });

  it('isOn follows setSettings and persists, merging partial updates', () => {
    const st = fake();
    const s = createStore(st);
    s.setSettings({ features: { tone: false } as never });
    s.setSettings({ features: { leaderboard: false } as never });
    expect(isOn(s, 'tone')).toBe(false);
    expect(isOn(s, 'leaderboard')).toBe(false);
    expect(isOn(s, 'staff')).toBe(true);
    const again = createStore(st);
    expect(isOn(again, 'tone')).toBe(false);
    expect(isOn(again, 'themes')).toBe(true);
  });

  it('ignores non-boolean and unknown feature values', () => {
    const s = createStore(null);
    s.setSettings({ features: { staff: 'no', bogus: false } as never });
    expect(isOn(s, 'staff')).toBe(true);
    expect(Object.keys(s.getSettings().features)).not.toContain('bogus');
  });

  it('malformed features on load fall back to defaults', () => {
    for (const bad of ['"x"', '[1]', '7', 'null', '{"staff":"no","tone":0,"zzz":false}']) {
      const s = createStore(fake(`{"settings":{"staff":true,"latencyMs":0,"features":${bad}}}`));
      for (const id of IDS) expect(isOn(s, id)).toBe(!OFF.has(id));
    }
    const s = createStore(fake('{"settings":{"staff":true,"latencyMs":0,"features":{"tone":false,"drills":"x"}}}'));
    expect(isOn(s, 'tone')).toBe(false);
    expect(isOn(s, 'drills')).toBe(true);
  });

  it('old blobs without features load unchanged', () => {
    const s = createStore(fake('{"settings":{"staff":false,"latencyMs":40},"levels":{"a":"hard"}}'));
    expect(s.getSettings().staff).toBe(false);
    expect(s.getSettings().latencyMs).toBe(40);
    expect(s.getLevel('a')).toBe('hard');
    expect(isOn(s, 'staff')).toBe(true);
  });

  it('with the staff feature off, Hard shows solid blocks and no staff', () => {
    expect(levelLook('hard', true, false)).toEqual({ staff: 0, blocks: 'solid' });
    expect(levelLook('hard', false, false)).toEqual({ staff: 0, blocks: 'solid' });
    expect(levelLook('easy', true, false).staff).toBe(0);
    expect(levelLook('hard', true).staff).toBe(1);
  });
});

describe('piano', () => {
  const recorderOnly = ['tone', 'tuner', 'progression', 'drills', 'playTogether', 'duetParts', 'secondHarmony', 'concert', 'fifeDrum'] as const;
  it('choosing the piano turns the recorder features off, and the recorder brings them back', () => {
    const s = createStore(null);
    s.setSettings({ instrument: 'piano', features: { fifeDrum: true } });
    for (const id of recorderOnly) expect(isOn(s, id), id).toBe(false);
    expect(isOn(s, 'legend')).toBe(true);
    s.setSettings({ instrument: 'soprano' });
    for (const id of recorderOnly) expect(isOn(s, id), id).toBe(true);
  });
  it('the measured tuning becomes the written offset, and survives a reload', () => {
    const st = fake();
    const s = createStore(st);
    s.setSettings({ instrument: 'piano', pianoCents: -43 });
    expect(currentInstrument(createStore(st)).writtenOffset).toBeCloseTo(0.43);
    s.setSettings({ pianoCents: 900 });
    expect(s.getSettings().pianoCents).toBe(-43);
  });
  it('with the piano switch off, a stored piano falls back to soprano', () => {
    const s = createStore(null);
    s.setSettings({ instrument: 'piano', features: { piano: false } });
    expect(currentInstrument(s).id).toBe('soprano');
    expect(isOn(s, 'tuner')).toBe(true);
  });
});
