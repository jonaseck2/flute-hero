import { describe, expect, it } from 'vitest';
import { saveRunEvidence } from '../../src/ui/runEvidence';
import { createStore } from '../../src/storage/store';
import { easyVersion } from '../../src/game/easyVersion';
import { LEVELS } from '../../src/game/levels';
import { LIBRARY } from '../../src/library/songs';
import { stationExercises } from '../../src/progress/stations';
import type { RunMeta } from '../../src/progress/evidence';
import type { NoteStat } from '../../src/game/weakness';
import type { Song } from '../../src/song/types';

const clean = (s: Song): NoteStat[] => s.notes.map((n, i) => ({
  midi: n.midi, prevMidi: i > 0 ? s.notes[i - 1]!.midi : null, grade: 'perfect', cents: 0, wobble: 0, clean: true,
  dtMs: null, beats: n.beats, firstTry: true, squeak: false,
}));
const meta = (o: Partial<RunMeta> = {}): RunMeta => ({ mode: 'practice', level: 'medium', tempo: 0.85, stars: 3, listened: false, date: '2026-12-01', ...o });

describe('saveRunEvidence: an Easy run on a folded song', () => {
  const stored = LIBRARY.find((s) => s.id === 'british-grenadiers')!;
  const easy = easyVersion(stored, LEVELS.easy.tempo);

  it('records skill occurrences on the folded notes and writes no per-note stats', () => {
    expect(easy.folded).toBeGreaterThan(0);
    const store = createStore(null);
    saveRunEvidence(store, { song: easy.song, folded: true, stats: clean(easy.song), shift: 0, meta: meta({ level: 'easy', tempo: LEVELS.easy.tempo }) });
    expect(store.getRunStats(stored.id)).toEqual([]);
    const n1 = store.getProgression().evidence.N1;
    expect(n1?.n ?? 0).toBeGreaterThan(0);
  });

  it('a run with every note writes per-note stats as before', () => {
    const store = createStore(null);
    saveRunEvidence(store, { song: stored, folded: false, stats: clean(stored), shift: 0, meta: meta() });
    expect(store.getRunStats(stored.id)).toHaveLength(1);
  });
});

describe('saveRunEvidence: station stamps on the end screen', () => {
  const song = stationExercises(1)[0]!;
  const run = { song, folded: false, stats: clean(song), shift: 0, meta: meta() };

  it("'path' sees the new stamp", () => {
    const store = createStore(null);
    store.setSettings({ persona: 'path' });
    expect(saveRunEvidence(store, run)).toEqual([1]);
  });

  for (const persona of ['free', 'explorer'] as const) {
    it(`'${persona}' sees no stamp, and the stamp is still stored`, () => {
      const store = createStore(null);
      store.setSettings({ persona });
      expect(saveRunEvidence(store, run)).toEqual([]);
      expect(store.getProgression().stamps[1]).toBe('2026-12-01');
    });
  }
});
