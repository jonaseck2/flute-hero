import { describe, expect, it } from 'vitest';
import type { TrackEvent } from '../../src/audio/tracker';
import { Practice } from '../../src/game/practice';
import { recordPhrasePass, splitPhrases } from '../../src/game/phrases';
import { LIBRARY } from '../../src/library/songs';
import { createStore } from '../../src/storage/store';
import { loopSong } from '../../src/ui/playModel';
import { renderPerformance } from '../helpers/virtualPlayer';
import { runOffline, trackOffline } from '../helpers/offline';

// Closed loop: every phrase of three library songs, rendered by the virtual player and detected offline
// as the app's loop does (loopSong, then Practice), is played with every note at the first try. Two such
// passes mark the phrase learned in the store.
describe('phrase practice: closed loop', () => {
  for (const song of LIBRARY.slice(0, 3)) {
    it(`${song.id}: each phrase completes first-try and is learned after two passes`, () => {
      const store = createStore(null);
      const phrases = splitPhrases(song);
      expect(phrases.length).toBeGreaterThan(1);
      phrases.forEach((ph, i) => {
        const loop = loopSong(song, ph)!;
        expect(loop.notes.length, `${song.id} phrase ${i}`).toBeGreaterThan(0);
        const events = trackOffline(runOffline(renderPerformance(loop), 48000));
        const run = (): boolean => {
          const p = new Practice(loop);
          for (const e of events as TrackEvent[]) p.onEvent(e);
          const r = p.result();
          expect(p.done, `${song.id} phrase ${i} done`).toBe(true);
          return r.firstTry === r.total;
        };
        const first = run();
        expect(first, `${song.id} phrase ${i} first-try`).toBe(true);
        expect(recordPhrasePass(store, song, ph, first)).toBe(false);
        expect(recordPhrasePass(store, song, ph, run())).toBe(true);
      });
      expect(store.getPhraseProgress(song.id)).toEqual(phrases.map(() => true));
    });
  }
});
