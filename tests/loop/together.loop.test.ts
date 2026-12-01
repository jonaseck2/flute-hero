import { afterAll, describe, expect, it } from 'vitest';
import { fitOctaves } from '../../src/song/instruments';
import { LEVELS } from '../../src/game/levels';
import { playerSong, turnsPlan } from '../../src/game/turns';
import { LIBRARY } from '../../src/library/songs';
import { INSTRUMENTS, type Instrument, type InstrumentId } from '../../src/song/instruments';
import type { Song } from '../../src/song/types';
import { playTeamDetailed, playTurnsDetailed, type TeamRun, type TurnsRun } from '../helpers/playTogetherOffline';
import { mixParts, renderPerformance, TIMBRES, type PerformanceOpts } from '../helpers/virtualPlayer';

// Closed loop, Take turns: each player's phrases are rendered by the virtual player (their own recorder
// and timbre), summed onto one microphone signal and judged by TurnsSession through the offline harness.
const SONGS = ['vysjnij-volotjok', 'fairy-dance', 'skye-boat-song', 'farandole'];
const LEVEL = 'medium' as const;
const SR = 48000;
const TEMPO = LEVELS[LEVEL].tempo;
const song = (id: string): Song => LIBRARY.find((s) => s.id === id)!;

type Seat = { id: InstrumentId; timbre: keyof typeof TIMBRES };
const SOPRANOS: Seat[] = [{ id: 'soprano', timbre: 'sopranoA' }, { id: 'soprano', timbre: 'sopranoB' }];
const MIXED3: Seat[] = [{ id: 'soprano', timbre: 'sopranoA' }, { id: 'alto', timbre: 'alto' }, { id: 'soprano', timbre: 'sopranoB' }];
const SIX: Seat[] = [
  { id: 'soprano', timbre: 'sopranoA' }, { id: 'alto', timbre: 'alto' }, { id: 'tenor', timbre: 'tenor' },
  { id: 'soprano', timbre: 'sopranoB' }, { id: 'alto', timbre: 'alto' }, { id: 'tenor', timbre: 'tenor' },
];

const rows: string[] = [];
const pct = (a: number[], p: number): string => {
  if (a.length === 0) return '-';
  const s = [...a].sort((x, y) => x - y);
  return String(Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))]!));
};

function run(id: string, seats: Seat[], perPlayer: (p: number) => PerformanceOpts = () => ({})): { run: TurnsRun; plan: ReturnType<typeof turnsPlan>; insts: Instrument[] } {
  const s = song(id);
  const insts = seats.map((x) => INSTRUMENTS[x.id]);
  const plan = turnsPlan(s, seats.length, TEMPO);
  const audio = mixParts(
    seats.map((x, p) =>
      renderPerformance(playerSong(plan, p, insts[p]!).song, {
        tempo: TEMPO, instrument: x.id, harmonics: TIMBRES[x.timbre], seed: 11 + p, ...perPlayer(p),
      }),
    ),
  );
  return { run: playTurnsDetailed(s, insts, audio, SR, LEVEL), plan, insts };
}

function report(label: string, id: string, r: TurnsRun): void {
  r.summaries.forEach((sm, p) => {
    const wrong = r.judgements.filter((x) => x.player === p && x.j.kind === 'wrong').length;
    const hit = sm.grades.filter((g) => g !== null && g !== 'close').length;
    const miss = r.missed.filter((m) => m.player === p).length;
    rows.push(`${label.padEnd(18)} ${id.padEnd(17)} p${p + 1} notes=${String(sm.total).padStart(2)} hit=${String(hit).padStart(2)} wrong=${wrong} missed=${miss} lag p50/p95=${pct(sm.dts, 0.5)}/${pct(sm.dts, 0.95)} ms`);
  });
}

function expectClean(r: TurnsRun): void {
  r.summaries.forEach((sm, p) => {
    expect(sm.total, `player ${p + 1} has notes`).toBeGreaterThan(0);
    expect(sm.firstTry, `player ${p + 1} first-try`).toBe(sm.total);
    expect(sm.stars, `player ${p + 1} stars`).toBe(3);
  });
  expect(r.judgements.filter((x) => x.j.kind === 'wrong' || (x.j.kind === 'close' && x.j.played !== x.j.expected))).toEqual([]);
  expect(r.missed).toEqual([]);
}

afterAll(() => console.log(`\nTake turns, ${LEVEL}, tempo ${TEMPO}\n${rows.join('\n')}`));

describe('turns: closed loop', () => {
  for (const id of SONGS) {
    it(`turns clean, 2 sopranos: ${id}`, () => {
      const { run: r } = run(id, SOPRANOS);
      report('2 sopranos', id, r);
      expectClean(r);
    });
    it(`turns clean, soprano + alto + soprano: ${id}`, () => {
      const { run: r } = run(id, MIXED3);
      report('soprano+alto+sop', id, r);
      expectClean(r);
    });
    it(`turns clean, 6 players (soprano/alto/tenor mix): ${id}`, () => {
      const { run: r } = run(id, SIX);
      report('6 players', id, r);
      expectClean(r);
    });
  }

  it('turns wrong notes stay with their player', () => {
    const id = 'fairy-dance';
    const clean = run(id, SOPRANOS).run;
    const wrongIdx = [1, 4, 7];
    const plan = turnsPlan(song(id), 2, TEMPO);
    const p2 = playerSong(plan, 1, INSTRUMENTS.soprano).song;
    const wrongAt = Object.fromEntries(wrongIdx.map((i) => [i, p2.notes[i]!.midi + 6]));
    const { run: r } = run(id, SOPRANOS, (p) => (p === 1 ? { wrongAt } : {}));
    report('p2 wrong x3', id, r);
    expect(r.summaries[0]).toEqual(clean.summaries[0]);
    expect(r.summaries[1]!.firstTry).toBe(clean.summaries[1]!.firstTry - 3);
    expect(r.judgements.filter((x) => x.player === 0 && x.j.kind === 'wrong')).toEqual([]);
  });

  // A right-pitch onset up to 400 ms after its note resolves as Close, but the tracker confirms an onset
  // about 80 ms (holdMs) after it starts and tick() runs every frame, so the note is marked missed first
  // when the player is late by more than about 300 ms. Measured: 290 ms late is Close, 320 ms and 380 ms are a
  // Miss for the owner. Either way the next player gets no mark from it.
  for (const [late, grade, missed] of [[290, 'close', 0], [380, null, 1]] as const) {
    it(`turns late note at handover, ${late} ms: owner's ${grade ?? 'miss'}, no mark for the next player`, () => {
      const id = 'fairy-dance';
      const plan = turnsPlan(song(id), 2, TEMPO);
      const lastOfA = plan.owner.findIndex((o) => o === 1) - 1; // player 1's first phrase ends where player 2's begins
      expect(lastOfA).toBeGreaterThan(0);
      const { run: r } = run(id, SOPRANOS, (p) => (p === 0 ? { shiftMs: { [lastOfA]: late } } : {}));
      report(`p1 last +${late} ms`, id, r);
      expect(r.summaries[0]!.grades[lastOfA]).toBe(grade);
      expect(r.missed.filter((m) => m.player === 0)).toHaveLength(missed);
      expect(r.judgements.filter((x) => x.player === 1 && (x.j.kind === 'wrong' || x.j.kind === 'close'))).toEqual([]);
      expect(r.missed.filter((m) => m.player === 1)).toEqual([]);
      expect(r.summaries[1]!.firstTry).toBe(r.summaries[1]!.total);
    });
  }
});

// Closed loop, Team: every player plays the whole melody on their own recorder and timbre, the voices are
// summed onto one microphone signal and judged by TeamSession (one tracker, octave-folding PlayAlong).
const teamRows: string[] = [];
afterAll(() => console.log(`\nTeam, ${LEVEL}, tempo ${TEMPO}\n${teamRows.join('\n')}`));

type TeamSeat = Seat & { cents?: number; jitterMs?: number };
const TEAM_CASES: Record<string, TeamSeat[]> = {
  'team 2 sopranos detuned': [
    { id: 'soprano', timbre: 'sopranoA', jitterMs: 20 },
    { id: 'soprano', timbre: 'sopranoB', cents: 10, jitterMs: 20 },
  ],
  'team soprano + tenor': [{ id: 'soprano', timbre: 'sopranoA' }, { id: 'tenor', timbre: 'tenor' }],
  'team soprano + alto': [{ id: 'soprano', timbre: 'sopranoA' }, { id: 'alto', timbre: 'alto' }],
  'team 6 players': [
    { id: 'soprano', timbre: 'sopranoA', jitterMs: 15 }, { id: 'alto', timbre: 'alto', jitterMs: 15, cents: -8 },
    { id: 'tenor', timbre: 'tenor', jitterMs: 15 }, { id: 'soprano', timbre: 'sopranoB', jitterMs: 15, cents: 10 },
    { id: 'alto', timbre: 'alto', jitterMs: 15, cents: 6 }, { id: 'tenor', timbre: 'tenor', jitterMs: 15, cents: -10 },
  ],
};

function runTeam(id: string, seats: TeamSeat[]): TeamRun {
  const s = song(id);
  const insts = seats.map((x) => INSTRUMENTS[x.id]);
  const audio = mixParts(
    seats.map((x, p) =>
      renderPerformance(fitOctaves(s, insts[p]!).song, {
        tempo: TEMPO, instrument: x.id, harmonics: TIMBRES[x.timbre], seed: 31 + 7 * p,
        centsOffset: x.cents ?? 0, jitterMs: x.jitterMs ?? 0,
      }),
    ),
  );
  return playTeamDetailed(s, insts, audio, SR, LEVEL);
}

describe('team: closed loop', () => {
  for (const [label, seats] of Object.entries(TEAM_CASES)) {
    for (const id of SONGS) {
      it(`${label}: ${id}`, () => {
        const r = runTeam(id, seats);
        const sm = r.summary;
        const wrong = r.judgements.filter((j) => j.kind === 'wrong').length;
        const close = r.judgements.filter((j) => j.kind === 'close').length;
        const onsets = sm.grades.filter((g) => g === 'perfect' || g === 'great').length;
        teamRows.push(`${label.padEnd(26)} ${id.padEnd(17)} notes=${String(sm.total).padStart(2)} firstTry=${String(sm.firstTry).padStart(2)} perfect/great=${String(onsets).padStart(2)} wrong=${wrong} close=${close} missed=${r.missed.length} stars=${sm.stars}`);
        expect(sm.firstTry / sm.total).toBeGreaterThanOrEqual(0.95);
        expect(r.missed).toEqual([]);
        expect(wrong).toBeLessThanOrEqual(1);
        // The sustain fallback (Good) may rescue a few repeats, but tracked onsets must carry the run.
        expect(onsets / sm.total).toBeGreaterThanOrEqual(0.85);
      });
    }
  }
});

// Team must not credit a note nobody played, and must not mark a played one wrong.
describe('team: closed loop, held and lone voices', () => {
  const adjacentRepeats = (id: string): number => {
    const n = fitOctaves(song(id), INSTRUMENTS.soprano).song.notes;
    return n.filter((x, i) => i > 0 && x.midi === n[i - 1]!.midi).length;
  };
  for (const id of ['fairy-dance', 'farandole']) {
    it(`team: a note held through a repeated pitch is a Miss for the repeat, not Good: ${id}`, () => {
      const s = song(id);
      const insts = [INSTRUMENTS.soprano];
      const repeats = adjacentRepeats(id);
      expect(repeats).toBeGreaterThan(3);
      const audio = renderPerformance(fitOctaves(s, insts[0]!).song, {
        tempo: TEMPO, instrument: 'soprano', harmonics: TIMBRES.sopranoA, seed: 5, mergeRepeats: true,
      });
      const r = playTeamDetailed(s, insts, audio, SR, LEVEL);
      teamRows.push(`${'team held repeats'.padEnd(26)} ${id.padEnd(17)} notes=${String(r.summary.total).padStart(2)} firstTry=${String(r.summary.firstTry).padStart(2)} repeats=${repeats} missed=${r.missed.length}`);
      expect(r.missed).toHaveLength(repeats);
      expect(r.summary.firstTry).toBe(r.summary.total - repeats);
      expect(r.judgements.filter((j) => j.kind === 'wrong')).toEqual([]);
    });
  }

  it('team: a tenor next to a soprano is found when it plays alone', () => {
    const id = 'fairy-dance';
    const s = song(id);
    const insts = [INSTRUMENTS.soprano, INSTRUMENTS.tenor];
    const audio = renderPerformance(fitOctaves(s, INSTRUMENTS.tenor).song, {
      tempo: TEMPO, instrument: 'tenor', harmonics: TIMBRES.tenor, seed: 9,
    });
    const r = playTeamDetailed(s, insts, audio, SR, LEVEL);
    teamRows.push(`${'team tenor alone'.padEnd(26)} ${id.padEnd(17)} notes=${String(r.summary.total).padStart(2)} firstTry=${String(r.summary.firstTry).padStart(2)} missed=${r.missed.length}`);
    expect(r.summary.firstTry / r.summary.total).toBeGreaterThanOrEqual(0.95);
    expect(r.missed).toEqual([]);
  });
});

