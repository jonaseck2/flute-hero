import { afterAll, describe, expect, it } from 'vitest';
import { LIBRARY } from '../../src/library/songs';
import { harmonyParts } from '../../src/duet/harmony';
import { LEVELS } from '../../src/game/levels';
import { PlayAlong } from '../../src/game/playalong';
import { NoteTracker } from '../../src/audio/tracker';
import { rmsDb } from '../../src/audio/pitch';
import { melodyExclude } from '../../src/harmony/exclude';
import { FreeSession } from '../../src/harmony/ladder';
import { SOPRANO } from '../../src/song/instruments';
import type { Song } from '../../src/song/types';
import { melodyWaveform } from '../../src/harmony/melodyVoice';
import { SPEAKER_DELAYS_MS, SPEAKER_LEVELS_DB, SPEAKER_MELODY_DB } from '../../src/harmony/harmonyConfig';
import { mixParts, LEAD_S, renderPerformance } from '../helpers/virtualPlayer';
import { runOffline } from '../helpers/offline';

// Second harmony with the phone speaker. The virtual player plays part 2 (harmonyParts) with the soprano
// timbre. The app's melody voice is mixed in at -20..0 dB against the player and 0/40/80 ms late. The mix
// runs through analyseFrame (with `exclude`) -> NoteTracker -> PlayAlong, as the app would.
const SR = 48000;
const IDS = ['jingle-bells', 'skye-boat-song', 'uti-grona-lunden', 'nu-gronskar-det'];
const NOTES = 24;
const TEMPO = LEVELS.easy.tempo;
const OFF = SOPRANO.writtenOffset;

const take = (id: string): Song => {
  const s = LIBRARY.find((x) => x.id === id) as Song;
  return { ...s, notes: s.notes.slice(0, NOTES) };
};

/** Mean level of the non-silent part, so the dB gap compares like with like. */
const activeDb = (a: Float32Array): number => {
  const hop = 2400;
  const loud: number[] = [];
  for (let i = 0; i + hop <= a.length; i += hop) {
    const d = rmsDb(a.subarray(i, i + hop));
    if (d > -45) loud.push(10 ** (d / 10));
  }
  return 10 * Math.log10(loud.reduce((x, y) => x + y, 0) / loud.length);
};

type Cell = { missed: number; wrong: number; extra: number; hits: number; notes: number };

/** Options of one run. `storedMs` is the latency the app has stored, `delayMs` the true delay of the speaker and of the player. */
type RunOpts = { delayMs: number; storedMs?: number; playerOn?: boolean; judged?: 'part2' | 'melody' | 'free' };

/** `a` moved `ms` later, same length. */
const late = (a: Float32Array, ms: number): Float32Array => {
  const n = Math.round((ms / 1000) * SR);
  const out = new Float32Array(a.length);
  out.set(a.subarray(0, a.length - n), n);
  return out;
};

/**
 * Mixes the voices, runs the pipeline with the app's own exclusion (melodyExclude). The melody and the player are both
 * `delayMs` late. `judged` 'melody' scores the mix against the melody itself (only `exclude` keeps the speaker from being
 * a hit), 'free' scores it with FreeSession as the ear ladder does (no `expect`).
 */
function run(song: Song, melodyDb: number, o: RunOpts): Cell {
  const { delayMs, storedMs = delayMs, playerOn = true, judged = 'part2' } = o;
  const parts = harmonyParts(song, 2);
  const p2 = parts[1]!;
  const player = renderPerformance(p2, { tempo: TEMPO, jitterMs: 20, centsOffset: 8, harmonics: [1, 0.25, 0.08], seed: 5, sampleRate: SR });
  const playerDb = activeDb(player);
  const melody = melodyWaveform(song, TEMPO, OFF, SR, { amp: 0.3, leadS: LEAD_S, delayMs });
  const gain = 10 ** ((playerDb + melodyDb - activeDb(melody)) / 20);
  const mix = mixParts([playerOn ? late(player, delayMs) : new Float32Array(player.length), melody.map((v) => v * gain)]);
  const bps = (song.bpm * TEMPO) / 60;
  const L = storedMs / 1000;
  const exclude = (t: number) => melodyExclude(song, judged === 'part2' ? p2 : null, t, LEAD_S, bps, L);
  const frames = runOffline(mix, SR, 800, SOPRANO, undefined, exclude);
  const tracker = new NoteTracker({ range: SOPRANO.range });
  if (judged === 'free') {
    const session = new FreeSession(song, TEMPO);
    for (const f of frames) for (const e of tracker.push(f)) session.onEvent(e, e.t - LEAD_S - L);
    const sum = session.summary(mix.length / SR - LEAD_S - L);
    return { hits: sum.hits, missed: sum.results.filter((r) => r === 'missed').length, wrong: sum.results.filter((r) => r === 'clash').length, extra: 0, notes: sum.total };
  }
  const engine = new PlayAlong(judged === 'part2' ? p2 : song, TEMPO, { perfectMs: LEVELS.easy.perfectMs, latencyMs: 0 });
  let wrong = 0;
  let extra = 0;
  for (const f of frames) {
    for (const e of tracker.push(f)) {
      const j = engine.onEvent(e, e.t - LEAD_S - L);
      if (!j) { if (e.type === 'onset') extra++; continue; }
      if (j.kind === 'wrong') wrong++;
    }
    engine.tick(f.t - LEAD_S - L);
  }
  const grades = engine.summary().grades;
  const hits = grades.filter((g) => g !== null).length;
  return { hits, missed: grades.length - hits, wrong, extra, notes: grades.length };
}

type Row = { db: number; delay: number; c: Cell };
const table: Row[] = [];

describe('second harmony: speaker gap table', () => {
  for (const db of SPEAKER_LEVELS_DB) {
    for (const delay of SPEAKER_DELAYS_MS) {
      it(`melody ${db} dB, delay ${delay} ms`, { timeout: 60_000 }, () => {
        const c: Cell = { hits: 0, missed: 0, wrong: 0, extra: 0, notes: 0 };
        for (const id of IDS) {
          const r = run(take(id), db, { delayMs: delay });
          for (const k of Object.keys(c) as (keyof Cell)[]) c[k] += r[k];
        }
        table.push({ db, delay, c });
        console.log(`melody ${String(db).padStart(4)} dB delay ${String(delay).padStart(2)} ms: notes ${c.notes} missed ${c.missed} wrong ${c.wrong} extra ${c.extra}`);
      });
    }
  }

  it('guard: the melody alone (player silent) scores 0 hits, judged as part 2 and judged as the melody itself', () => {
    for (const db of SPEAKER_LEVELS_DB) {
      for (const delay of SPEAKER_DELAYS_MS) {
        for (const id of IDS) {
          for (const judged of ['part2', 'melody'] as const) {
            const r = run(take(id), db, { delayMs: delay, playerOn: false, judged });
            expect(r.hits, `${id} ${db} dB ${delay} ms judged ${judged}`).toBe(0);
          }
        }
      }
    }
  }, 120_000);

  for (const L of [150, 350]) {
    it(`latency: player and speaker ${L} ms late, stored latency ${L} ms: 0 missed, 0 wrong at SPEAKER_MELODY_DB`, { timeout: 60_000 }, () => {
      const c: Cell = { hits: 0, missed: 0, wrong: 0, extra: 0, notes: 0 };
      for (const id of IDS) {
        const r = run(take(id), SPEAKER_MELODY_DB ?? -20, { delayMs: L });
        for (const k of Object.keys(c) as (keyof Cell)[]) c[k] += r[k];
      }
      console.log(`latency ${L} ms stored ${L} ms: notes ${c.notes} missed ${c.missed} wrong ${c.wrong} extra ${c.extra}`);
      expect(c.missed).toBe(0);
      expect(c.wrong).toBe(0);
    });
  }

  it('guard: stored latency 0, true delay 80 and 150 ms, player silent: 0 hits in the lanes and on the ear ladder', { timeout: 120_000 }, () => {
    for (const db of SPEAKER_LEVELS_DB) {
      for (const delay of [80, 150]) {
        for (const id of IDS) {
          for (const judged of ['part2', 'melody', 'free'] as const) {
            const r = run(take(id), db, { delayMs: delay, storedMs: 0, playerOn: false, judged });
            expect(r.hits, `${id} ${db} dB true ${delay} ms stored 0 judged ${judged}`).toBe(0);
          }
        }
      }
    }
  });

  afterAll(() => {
    const pass = (db: number): boolean => table.filter((r) => r.db === db).every((r) => r.c.missed === 0 && r.c.wrong === 0);
    const loudest = [...SPEAKER_LEVELS_DB].sort((a, b) => b - a).find(pass) ?? null;
    console.log(`SPEAKER_MELODY_DB earned by the table: ${loudest}`);
    (globalThis as { __speaker?: number | null }).__speaker = loudest;
  });

  it('SPEAKER_MELODY_DB equals the loudest level with 0 missed and 0 wrong at every delay', () => {
    const pass = (db: number): boolean => table.filter((r) => r.db === db).every((r) => r.c.missed === 0 && r.c.wrong === 0);
    const loudest = [...SPEAKER_LEVELS_DB].sort((a, b) => b - a).find(pass) ?? null;
    expect(SPEAKER_MELODY_DB).toBe(loudest);
  });
});
