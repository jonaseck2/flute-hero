import { describe, expect, it } from 'vitest';
import type { TrackEvent } from '../../src/audio/tracker';
import { easyVersion, FOLD_BELOW_S } from '../../src/game/easyVersion';
import { LEVELS } from '../../src/game/levels';
import { PlayAlong } from '../../src/game/playalong';
import { Practice } from '../../src/game/practice';
import { structuralNotes, recognisability } from '../../src/game/recognise';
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

  it('folds some of the grenadiers notes and the version passes the gate', () => {
    expect(easy.folded).toBeGreaterThan(0);
    expect(easy.self).toBeGreaterThanOrEqual(0.68);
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

  // Measure the gap: every song that folds, original vs Easy version, both played by the virtual player at Easy tempo.
  const folding = LIBRARY.filter((s) => easyVersion(s, T).folded > 0);

  const play = (song: Song) => {
    const spec = LEVELS.easy;
    const evs = events(song, spec.tempo);
    const along = new PlayAlong(song, spec.tempo, { perfectMs: spec.perfectMs, latencyMs: 0 });
    let extraA = 0;
    for (const e of evs) {
      const j = along.onEvent(e, e.t - LEAD_S);
      if (j && j.kind !== 'hit') extraA++;
    }
    const sum = along.summary();
    const p = new Practice(song);
    let extraP = 0;
    for (const e of evs) {
      const j = p.onEvent(e);
      if (j && j.kind !== 'hit') extraP++;
    }
    return {
      alongStars: sum.stars,
      missed: sum.grades.filter((g) => g === null || g === undefined).length,
      extra: extraA,
      practiceStars: p.result().stars,
      practiceMissed: song.notes.length - p.index,
      practiceExtra: extraP,
    };
  };

  it('every song that folds: the Easy version reaches at least the original stars with 0 extra notes', () => {
    expect(folding.length).toBeGreaterThan(0);
    const rows = folding.map((s) => {
      const e = easyVersion(s, T);
      return { id: s.id, folded: e.folded, orig: play(s), easy: play(e.song) };
    });
    const f = (r: ReturnType<typeof play>): string => `${r.alongStars}* m${r.missed} x${r.extra} | P ${r.practiceStars}* m${r.practiceMissed} x${r.practiceExtra}`;
    console.log(
      ['song | folded | original at Easy: PlayAlong stars/missed/extra | Practice | Easy version: same', ...rows.map((r) => `${r.id} | ${r.folded} | ${f(r.orig)} || ${f(r.easy)}`)].join('\n'),
    );
    for (const r of rows) {
      expect(r.easy.alongStars, `${r.id} play along stars`).toBeGreaterThanOrEqual(r.orig.alongStars);
      expect(r.easy.extra, `${r.id} play along extra`).toBe(0);
      expect(r.easy.practiceStars, `${r.id} practice stars`).toBeGreaterThanOrEqual(r.orig.practiceStars);
      expect(r.easy.practiceExtra, `${r.id} practice extra`).toBe(0);
    }
  }, 600_000);

  it('no fold puts two equal pitches side by side that were not side by side before', () => {
    const pairs = (ns: { midi: number }[]): number => ns.filter((n, i) => i > 0 && n.midi === ns[i - 1]!.midi).length;
    const rows = folding.map((s) => ({ id: s.id, before: pairs(s.notes), after: pairs(easyVersion(s, T).song.notes) }));
    console.log(rows.map((r) => `${r.id}: equal-pitch pairs ${r.before} -> ${r.after}`).join('\n'));
    for (const r of rows) expect(r.after, r.id).toBeLessThanOrEqual(r.before);
  });

  it('every library song: prints id, folded, self, identified; each fold passes the gate and keeps its skeleton', () => {
    const rows = LIBRARY.map((s) => {
      const r = easyVersion(s, T);
      const g = r.folded > 0 ? recognisability(r.song, s, LIBRARY, T) : null;
      return { s, r, g, fast: s.notes.some((n) => (n.beats * 60) / (s.bpm * T) < FOLD_BELOW_S) };
    });
    console.log(
      ['id | folded | self | identified', ...rows.map(({ s, r, g }) => `${s.id} | ${r.folded}/${s.notes.length} | ${r.self.toFixed(3)} | ${g ? g.identified : '-'}`)].join('\n'),
    );
    for (const { s, r, g, fast } of rows) {
      if (!fast) expect(r.folded, s.id).toBe(0);
      expect(r.folded, s.id).toBeLessThanOrEqual(Math.floor(s.notes.length / 3));
      if (r.folded > 0) {
        expect(g!.pass, `${s.id} gate`).toBe(true);
        expect(g!.skeleton, `${s.id} skeleton`).toBe(true);
        expect(g!.identified, `${s.id} identified`).toBe(true);
        const kept = new Set(r.song.notes.map((n) => `${n.beat.toFixed(3)}:${n.midi}`));
        for (const k of structuralNotes(s, T)) expect(kept.has(`${s.notes[k]!.beat.toFixed(3)}:${s.notes[k]!.midi}`), `${s.id} note ${k}`).toBe(true);
      } else {
        expect(r.song, s.id).toBe(s);
      }
    }
    // Medium and Hard keep every note: the caller never applies the fold there (see playScreen), and the song is untouched.
    expect(grenadiers.notes.length).toBeGreaterThan(easy.song.notes.length);
  });
});
