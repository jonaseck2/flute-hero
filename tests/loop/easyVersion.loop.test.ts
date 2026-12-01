import { describe, expect, it } from 'vitest';
import type { TrackEvent } from '../../src/audio/tracker';
import { easyVersion, FOLD_BELOW_S } from '../../src/game/easyVersion';
import { LEVELS } from '../../src/game/levels';
import { PlayAlong } from '../../src/game/playalong';
import { Practice } from '../../src/game/practice';
import { LIBRARY } from '../../src/library/songs';
import { LEAD_S, renderPerformance } from '../helpers/virtualPlayer';
import { runOffline, trackOffline } from '../helpers/offline';
import type { Song } from '../../src/song/types';

const T = LEVELS.easy.tempo;
const events = (s: Song, tempo: number): TrackEvent[] => trackOffline(runOffline(renderPerformance(s, { tempo }), 48000));
const grenadiers = LIBRARY.find((s) => s.id === 'british-grenadiers')!;

// Closed loop: the Easy version of The British Grenadiers is rendered by the virtual player at Easy tempo and run
// through the offline detector, NoteTracker, Practice and PlayAlong, the way playScreen.ts does.
describe('easy version: closed loop', () => {
  const easy = easyVersion(grenadiers, T);

  it('folds some of the grenadiers notes', () => {
    expect(easy.folded).toBeGreaterThan(0);
    expect(easy.song.notes.length).toBe(grenadiers.notes.length - easy.folded);
  });

  it('Play along at Easy tempo on the Easy version gives 3 stars', () => {
    const spec = LEVELS.easy;
    const along = new PlayAlong(easy.song, spec.tempo, { perfectMs: spec.perfectMs, latencyMs: 0 });
    for (const e of events(easy.song, spec.tempo)) along.onEvent(e, e.t - LEAD_S);
    const sum = along.summary();
    expect(sum.stars).toBe(3);
    expect(sum.total).toBe(easy.song.notes.length);
  }, 120_000);

  it('Practice on the Easy version finishes with 3 stars', () => {
    const p = new Practice(easy.song);
    for (const e of events(easy.song, T)) p.onEvent(e);
    expect(p.done).toBe(true);
    expect(p.result().stars).toBe(3);
    expect(p.result().total).toBe(easy.song.notes.length);
  }, 120_000);

  it('folded counts per library song; a song with no fast notes folds 0', () => {
    const rows = LIBRARY.map((s) => {
      const r = easyVersion(s, T);
      return { id: s.id, folded: r.folded, total: s.notes.length, fast: s.notes.some((n) => (n.beats * 60) / (s.bpm * T) < FOLD_BELOW_S) };
    });
    console.log(rows.map((r) => `${r.id}: ${r.folded}/${r.total}`).join('\n'));
    for (const r of rows.filter((x) => !x.fast)) expect(r.folded, r.id).toBe(0);
    for (const r of rows) expect(r.folded, r.id).toBeLessThanOrEqual(Math.floor(r.total / 3));
    // Medium and Hard keep every note: the caller never applies the fold there (see playScreen), and the song is untouched.
    expect(grenadiers.notes.length).toBeGreaterThan(easy.song.notes.length);
  });
});
