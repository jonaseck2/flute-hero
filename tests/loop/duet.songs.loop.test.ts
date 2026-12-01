import { afterAll, describe, expect, it } from 'vitest';
import { harmonyParts } from '../../src/duet/harmony';
import { isCollision } from '../../src/duet/collision';
import { DUET_MAX_PARTS } from '../../src/duet/duetConfig';
import { LEVELS } from '../../src/game/levels';
import { LIBRARY } from '../../src/library/songs';
import { fitOctaves, INSTRUMENTS, type Instrument, type InstrumentId } from '../../src/song/instruments';
import type { Song } from '../../src/song/types';
import { playDuetDetailed, type DuetRun } from '../helpers/playTogetherOffline';
import { mixParts, renderPerformance, TIMBRES } from '../helpers/virtualPlayer';

// Closed loop, Duet on songs: harmonyParts renders one part per player (own recorder and timbre, 20 ms jitter,
// a few cents off), the parts are summed onto one signal with one part 6 dB down and judged by DuetSession.
const SONGS = ['vysjnij-volotjok', 'fairy-dance', 'skye-boat-song', 'farandole'];
const LEVEL = 'medium' as const;
const SR = 48000;
const TEMPO = LEVELS[LEVEL].tempo;
const QUIET_DB = -6;
const song = (id: string): Song => LIBRARY.find((s) => s.id === id)!;

type Seat = { id: InstrumentId; timbre: keyof typeof TIMBRES };
const SEATS: Record<number, Seat[]> = {
  2: [{ id: 'soprano', timbre: 'sopranoA' }, { id: 'alto', timbre: 'alto' }],
  3: [{ id: 'soprano', timbre: 'sopranoA' }, { id: 'soprano', timbre: 'sopranoB' }, { id: 'alto', timbre: 'alto' }],
  4: [{ id: 'soprano', timbre: 'sopranoA' }, { id: 'soprano', timbre: 'sopranoB' }, { id: 'alto', timbre: 'alto' }, { id: 'tenor', timbre: 'tenor' }],
};
const COUNTS = Array.from({ length: Math.max(2, DUET_MAX_PARTS) - 1 }, (_, i) => i + 2);

const rows: string[] = [];
const scaled = (a: Float32Array, db: number): Float32Array => a.map((v) => v * 10 ** (db / 20));

/** parts[p] is played by seats[p]; `quiet` is the part index played 6 dB down (null: none), `silent` a part not played at all. */
function run(parts: Song[], seats: Seat[], quiet: number | null, silent: number | null = null): { r: DuetRun; fitted: Song[]; insts: Instrument[] } {
  const insts = seats.map((x) => INSTRUMENTS[x.id]);
  const fitted = parts.map((p, i) => fitOctaves(p, insts[i]!).song);
  const audio = mixParts(
    seats.map((x, p) => {
      const a = renderPerformance(fitted[p]!, {
        tempo: TEMPO, instrument: x.id, harmonics: TIMBRES[x.timbre], jitterMs: 20, centsOffset: ((p * 7) % 11 - 5), seed: 11 + p,
      });
      if (p === silent) return new Float32Array(a.length);
      return p === quiet ? scaled(a, QUIET_DB) : a;
    }),
  );
  return { r: playDuetDetailed(parts, insts, audio, SR, LEVEL), fitted, insts };
}

/** True where the note's sounding pitch collides with another part's note at the same index. */
function collides(fitted: Song[], insts: Instrument[], part: number, index: number): boolean {
  const s = (p: number): number => fitted[p]!.notes[index]!.midi - insts[p]!.writtenOffset;
  return fitted.some((_, q) => q !== part && isCollision(s(part), s(q)));
}

afterAll(() => console.log(`\nDuet on songs, ${LEVEL}, tempo ${TEMPO}, quiet part ${QUIET_DB} dB\n${rows.join('\n')}`));

describe('duet: closed loop on songs', () => {
  for (const id of SONGS) {
    for (const n of COUNTS) {
      for (const quiet of [0, n - 1]) {
        it(`${id}, ${n} parts, part ${quiet + 1} at ${QUIET_DB} dB`, () => {
          // As togetherScreen: the parts are made for the players' instruments.
          const parts = harmonyParts(song(id), n, SEATS[n]!.map((x) => INSTRUMENTS[x.id]));
          const { r, fitted, insts } = run(parts, SEATS[n]!, quiet);
          r.summaries.forEach((sm, p) => {
            let nonColl = 0, nonCollHit = 0;
            for (let i = 0; i < sm.total; i++) {
              if (collides(fitted, insts, p, i)) continue;
              nonColl++;
              if (r.judgements.some((x) => x.part === p && x.j.index === i && x.j.kind === 'hit')) nonCollHit++;
            }
            const wrong = r.judgements.filter((x) => x.part === p && x.j.kind === 'wrong').length;
            const miss = r.missed.filter((m) => m.part === p).length;
            const pct = (100 * nonCollHit) / Math.max(1, nonColl);
            rows.push(`${id.padEnd(17)} ${n}p quiet p${quiet + 1} | p${p + 1} notes=${String(sm.total).padStart(3)} nonColl=${String(nonColl).padStart(3)} hit=${pct.toFixed(1).padStart(5)}% wrong=${wrong} missed=${miss} firstTry=${sm.firstTry}/${sm.total} stars=${sm.stars}`);
            expect(pct, `part ${p + 1} non-collision hits`).toBeGreaterThanOrEqual(95);
            expect(wrong, `part ${p + 1} correct notes judged wrong`).toBe(0);
          });
        });
      }
    }
  }

  // Mixed instruments: tenor, soprano, alto, soprano. With parts checked in written pitch these songs have 46-63 sounding
  // collisions each (2803 over the library), where DuetJudge credits a silent player by the collision rule.
  const MIXED: Seat[] = [{ id: 'tenor', timbre: 'tenor' }, { id: 'soprano', timbre: 'sopranoA' }, { id: 'alto', timbre: 'alto' }, { id: 'soprano', timbre: 'sopranoB' }];
  for (const id of ['jingle-bells', 'var-tupp-ar-dod', 'uti-grona-lunden', 'nu-tandas-tusen-juleljus']) {
    it(`mixed instruments: ${id}, 4 parts (tenor, soprano, alto, soprano), player 4 silent: 0 hits, every note missed`, () => {
      const parts = harmonyParts(song(id), 4, MIXED.map((x) => INSTRUMENTS[x.id]));
      const { r } = run(parts, MIXED, null, 3);
      const hits = r.judgements.filter((x) => x.part === 3 && (x.j.kind === 'hit' || x.j.kind === 'close')).length;
      const missed = r.missed.filter((m) => m.part === 3).length;
      rows.push(`${id.padEnd(17)} 4p mixed, p4 silent | p4 notes=${r.summaries[3]!.total} hits=${hits} missed=${missed}`);
      expect(hits, 'silent player credited').toBe(0);
      expect(missed).toBe(r.summaries[3]!.total);
    });
  }

  for (const id of SONGS) {
    it(`duet swapped parts: ${id}`, () => {
      const seats = SEATS[2]!;
      const [melody, second] = harmonyParts(song(id), 2) as [Song, Song];
      const a = run([melody, second], seats, 1);
      // Player 1 (soprano) plays part 2 and player 2 (alto) plays the melody: the part order and the instruments swap.
      const b = run([second, melody], seats, 0);
      const first = (r: DuetRun, p: number): number => r.summaries[p]!.firstTry;
      rows.push(`${id.padEnd(17)} swapped | melody firstTry ${first(a.r, 0)} -> ${first(b.r, 1)}, part 2 firstTry ${first(a.r, 1)} -> ${first(b.r, 0)} of ${a.r.summaries[0]!.total}`);
      expect(first(b.r, 1)).toBe(first(a.r, 0));
      expect(first(b.r, 0)).toBe(first(a.r, 1));
      for (const s of b.r.summaries) expect(s.firstTry).toBe(s.total);
      expect(b.r.judgements.filter((x) => x.j.kind === 'wrong')).toEqual([]);
    });
  }
});
