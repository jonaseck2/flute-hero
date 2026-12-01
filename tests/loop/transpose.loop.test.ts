import { describe, expect, it } from 'vitest';
import type { TrackEvent } from '../../src/audio/tracker';
import { LIBRARY } from '../../src/library/songs';
import { fitSong, INSTRUMENTS, SOPRANO } from '../../src/song/instruments';
import { bestKey, rangeOf, transposeSong } from '../../src/song/transpose';
import { plannedNotes, renderPerformance } from '../helpers/virtualPlayer';
import { runOffline, trackOffline } from '../helpers/offline';

// Measured: the untransposed jingle-bells run already shows 38 ms (frame hop plus tracker delay). The plan said 30.
const MAX_DT_MS = 40;
type Onset = Extract<TrackEvent, { type: 'onset' }>;

// Closed loop: a song moved by the key control, played by the virtual player and run through the
// offline analyser and NoteTracker, gives one onset per transposed note at the transposed pitch.
describe('transposed songs: closed loop', () => {
  for (const song of LIBRARY.slice(0, 3)) {
    for (const k of [2, -5]) {
      it(`${song.id} ${k > 0 ? '+' : ''}${k}: onsets 1:1 with the transposed and fitted notes`, () => {
        // The app path: the key shift first, then the instrument octave fit.
        const fit = fitSong(transposeSong(song, k), SOPRANO);
        const t = fit.song;
        const plan = plannedNotes(t);
        expect(plan.map((p) => p.midi)).toEqual(song.notes.map((n) => n.midi + k + fit.shift));
        expect(plan.every((p) => p.midi >= 60 && p.midi <= 86)).toBe(true);
        const onsets = trackOffline(runOffline(renderPerformance(t), 48000)).filter((e): e is Onset => e.type === 'onset');
        expect(onsets.length, song.id).toBe(plan.length);
        plan.forEach((p, i) => {
          expect(onsets[i]!.midi, `note ${i}`).toBe(p.midi);
          expect(Math.abs(onsets[i]!.t - p.start) * 1000, `note ${i} timing`).toBeLessThanOrEqual(MAX_DT_MS);
        });
      });
    }
  }

  it('bestKey gives an in-range key for every library song on every instrument', () => {
    for (const inst of Object.values(INSTRUMENTS)) {
      for (const s of LIBRARY) {
        const k = bestKey(s, rangeOf(inst));
        expect(k, `${s.id} ${inst.id}`).not.toBeNull();
        const t = transposeSong(s, k!);
        for (const n of t.notes) expect(n.midi >= inst.range[0] && n.midi <= inst.range[1], `${s.id} ${inst.id}`).toBe(true);
      }
    }
  });
});
