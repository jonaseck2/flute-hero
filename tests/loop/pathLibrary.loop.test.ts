import { describe, expect, it } from 'vitest';
import type { TrackEvent } from '../../src/audio/tracker';
import { LIBRARY } from '../../src/library/songs';
import { known } from '../../src/progress/evidence';
import { creditNodes, creditRun, stationOf } from '../../src/progress/stations';
import { createStore } from '../../src/storage/store';
import { runOffline, trackOffline } from '../helpers/offline';
import { playOffline } from '../helpers/playOffline';
import { plannedNotes, renderPerformance } from '../helpers/virtualPlayer';

type Onset = Extract<TrackEvent, { type: 'onset' }>;

// Closed loop over the public-domain Path songs (progression plan, Task 5): each song is rendered by the
// virtual player (printed slurs played slurred) and run through the offline analyser, the NoteTracker and
// the Practice engine, the same code path the app uses.
const RATE = 48000;
const PATH = ['au-clair-de-la-lune', 'amazing-grace', 'oh-susanna', 'swing-low-sweet-chariot', 'joy-to-the-world'];
const song = (id: string) => LIBRARY.find((s) => s.id === id)!;
const slurAt = (id: string): number[] => song(id).notes.flatMap((n, i) => (n.slur ? [i] : []));
const render = (id: string) => renderPerformance(song(id), { sampleRate: RATE, tongueAll: true, slurAt: slurAt(id) });

describe('Path songs: closed loop', () => {
  for (const id of PATH) {
    it(`${id}: onsets 1:1 with notes`, () => {
      const plan = plannedNotes(song(id), { slurAt: slurAt(id) });
      const onsets = trackOffline(runOffline(render(id), RATE)).filter((e): e is Onset => e.type === 'onset');
      expect(onsets.length, id).toBe(plan.length);
      plan.forEach((p, i) => {
        expect(onsets[i]!.midi, `${id} note ${i}`).toBe(p.midi);
        expect(Math.abs(onsets[i]!.t - p.start), `${id} note ${i} timing`).toBeLessThan(0.15);
      });
    }, 60_000);

    it(`${id}: a clean run at Medium in Practice gives 3 stars and credits the song's station nodes`, () => {
      const s = song(id);
      const run = playOffline(s, render(id), RATE, 'practice', 'medium');
      expect(run.stars, id).toBe(3);
      const store = createStore(null);
      store.updateProgression((p) => {
        creditRun(p, s, { mode: 'practice', level: 'medium', tempo: 0.85, stars: run.stars, listened: false, date: '2026-12-01' });
      });
      const p = store.getProgression();
      for (const n of creditNodes(s)) expect(known(p, n), `${id} ${n}`).toBe(true);
      expect(stationOf(s)).toBeGreaterThanOrEqual(1);
    }, 60_000);
  }

  it('amazing-grace: its printed slurs, played slurred, are T4 hits in the evidence', () => {
    const s = song('amazing-grace');
    expect(slurAt('amazing-grace')).toHaveLength(2);
    const run = playOffline(s, render('amazing-grace'), RATE, 'practice', 'medium');
    const store = createStore(null);
    store.recordSkillRun(s, run.stats, { mode: 'practice', level: 'medium', tempo: 0.85, stars: run.stars, listened: false, date: '2026-12-01' });
    const t4 = store.getProgression().evidence.T4!;
    expect(t4.n).toBe(2);
    expect(t4.recent).toBe('11');
  }, 60_000);
});
