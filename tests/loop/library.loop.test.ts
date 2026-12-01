import { describe, expect, it } from 'vitest';
import type { TrackEvent } from '../../src/audio/tracker';
import { LIBRARY, LIBRARY_SOURCES } from '../../src/library/songs';
import { plannedNotes, renderPerformance } from '../helpers/virtualPlayer';
import { runOffline, trackOffline } from '../helpers/offline';

type Onset = Extract<TrackEvent, { type: 'onset' }>;

// Closed loop over the songs with a public-domain source entry: a clean virtual performance,
// run through the offline analyser and NoteTracker, gives one onset per note at the right pitch.
describe('library songs with a source: closed loop', () => {
  const ids = Object.keys(LIBRARY_SOURCES);
  it('covers at least one song', () => expect(ids.length).toBeGreaterThan(0));
  for (const id of ids) {
    it(`${id}: onsets 1:1 with notes`, () => {
      const s = LIBRARY.find((x) => x.id === id);
      expect(s, id).toBeDefined();
      const plan = plannedNotes(s!);
      const onsets = trackOffline(runOffline(renderPerformance(s!), 48000)).filter((e): e is Onset => e.type === 'onset');
      expect(onsets.length, id).toBe(plan.length);
      plan.forEach((p, i) => {
        expect(onsets[i]!.midi, `${id} note ${i}`).toBe(p.midi);
        expect(Math.abs(onsets[i]!.t - p.start), `${id} note ${i} timing`).toBeLessThan(0.15);
      });
    });
  }
});
