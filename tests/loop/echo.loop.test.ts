import { describe, expect, it } from 'vitest';
import { ECHO_RUNGS, ECHO_TIMEOUT_S, EchoRun } from '../../src/progress/echo';
import { isMastered, nodesOfNote } from '../../src/progress/evidence';
import { SOPRANO } from '../../src/song/instruments';
import type { Song } from '../../src/song/types';
import { createStore } from '../../src/storage/store';
import { runOffline } from '../helpers/offline';
import { renderPerformance, type PerformanceOpts } from '../helpers/virtualPlayer';

// Closed loop for ear mode (progression plan, Task 6). The virtual player renders an echo item, EchoRun judges it with
// the same code the Ear screen runs (NoteTracker -> Practice -> RunToneLog), and the stats go through recordSkillRun.

const RATE = 48000;

function playEcho(song: Song, opts: PerformanceOpts = {}): EchoRun {
  const run = new EchoRun(song, SOPRANO);
  for (const f of runOffline(renderPerformance(song, { ...opts, sampleRate: RATE }), RATE)) run.push(f);
  return run;
}
const meta = (date: string) => ({ mode: 'practice' as const, level: 'medium' as const, tempo: 0, stars: 0, listened: true, ear: true, date });

describe('ear mode: closed loop', () => {
  const rows: string[] = [];
  for (const [r, rung] of ECHO_RUNGS.entries()) {
    it(`rung ${r}: the item played back completes with every note first-try`, () => {
      const song = rung.make(3);
      const run = playEcho(song);
      rows.push(`rung ${r}: ${song.notes.length} notes, done ${run.done}, ok ${run.ok}, ${run.elapsedS.toFixed(1)} s`);
      expect(run.done).toBe(true);
      expect(run.ok).toBe(true);
      expect(run.stats().every((s) => s.firstTry && s.grade !== null)).toBe(true);
    }, 30_000);
    it(`rung ${r}: one wrong note, no completion in ${ECHO_TIMEOUT_S} s, E1 miss`, () => {
      const song = rung.make(3);
      const run = playEcho(song, { wrongAt: { 1: song.notes[1]!.midi === 67 ? 69 : 67 } });
      expect(run.done).toBe(false);
      expect(run.ok).toBe(false);
      const store = createStore(null);
      store.recordSkillRun(song, run.stats(), meta('2026-12-01'));
      const e1 = store.getProgression().evidence.E1!;
      expect(e1.recent).toBe('0');
    }, 30_000);
  }

  it('10 clean items on 2 dates master E1; the same items with a wrong note do not', () => {
    const clean = createStore(null);
    const wrong = createStore(null);
    for (let k = 0; k < 10; k++) {
      const song = ECHO_RUNGS[k % 8]!.make(k + 1);
      const date = k < 5 ? '2026-12-01' : '2026-12-02';
      clean.recordSkillRun(song, playEcho(song).stats(), meta(date));
      const other = song.notes[1]!.midi === 67 ? 69 : 67;
      wrong.recordSkillRun(song, playEcho(song, { wrongAt: { 1: other } }).stats(), meta(date));
    }
    const ev = clean.getProgression().evidence.E1;
    console.log(`\nEar closed loop\n${rows.join('\n')}\nE1 clean: ${ev?.recent} n=${ev?.n}; wrong note: ${wrong.getProgression().evidence.E1?.recent}`);
    expect(isMastered(ev)).toBe(true);
    expect(isMastered(wrong.getProgression().evidence.E1)).toBe(false);
  }, 120_000);

  it('a performance that starts after 12 s does not count', () => {
    const song = ECHO_RUNGS[0]!.make(1);
    const run = new EchoRun(song, SOPRANO);
    const audio = renderPerformance(song, { sampleRate: RATE });
    const pad = new Float32Array(Math.round(ECHO_TIMEOUT_S * RATE));
    const late = new Float32Array(pad.length + audio.length);
    late.set(audio, pad.length);
    for (const f of runOffline(late, RATE)) run.push(f);
    expect(run.done).toBe(false);
  }, 30_000);

  it('2 of the notes played then silence: only the played notes and an E1 miss are recorded; pure silence records nothing', () => {
    const song = ECHO_RUNGS[3]!.make(2);
    const prefix: Song = { ...song, notes: song.notes.slice(0, 2) };
    const run = new EchoRun(song, SOPRANO);
    for (const f of runOffline(renderPerformance(prefix, { sampleRate: RATE }), RATE)) run.push(f);
    expect(run.done).toBe(false);
    const from = run.unreachedFrom();
    expect(from).toBe(2);
    const store = createStore(null);
    store.recordSkillRun(song, run.stats(), { ...meta('2026-12-01'), unreachedFrom: from });
    const ev = store.getProgression().evidence;
    const noteCount = Object.entries(ev).filter(([k]) => k !== 'E1').reduce((n, [, e]) => n + e!.n, 0);
    console.log(`partial item: ${song.notes.length} notes, reached 2, note occurrences ${noteCount}, E1 ${ev.E1?.recent}`);
    expect(noteCount).toBe([0, 1].reduce((n, i) => n + nodesOfNote(song, i).filter((id) => id[0] !== 'R' && id[0] !== 'M').length, 0));
    expect(ev.E1!.recent).toBe('0');

    const silent = new EchoRun(song, SOPRANO);
    const quiet = createStore(null);
    quiet.recordSkillRun(song, silent.stats(), { ...meta('2026-12-01'), unreachedFrom: silent.unreachedFrom() });
    expect(quiet.getProgression().evidence).toEqual({});
  }, 30_000);
});
