import { LEVELS, type Level } from '../../src/game/levels';
import type { GradedJudgement, RunSummary } from '../../src/game/grading';
import { turnsPlan, TurnsSession } from '../../src/game/turns';
import { TeamSession } from '../../src/game/team';
import type { Instrument } from '../../src/song/instruments';
import type { Song } from '../../src/song/types';
import { LEAD_S } from './virtualPlayer';
import { DuetSession } from '../../src/duet/session';
import { FRAME_N } from '../../src/duet/duetConfig';
import { runOffline, slideBuffers } from './offline';

export type TurnsRun = {
  summaries: RunSummary[];
  judgements: { player: number; j: GradedJudgement }[];
  missed: { player: number; index: number }[];
};

/**
 * A whole Take-turns run, offline, through the code the app uses: runOffline with the session's
 * per-frame instrument, then TurnsSession.push and tick with t0 = LEAD_S. `song` is the original song:
 * the plan is rebuilt here at the level's tempo, so render the players from `turnsPlan(song, n, tempo)`
 * with the same arguments. Test helper only.
 */
export function playTurnsDetailed(song: Song, insts: Instrument[], audio: Float32Array, sampleRate: number, level: Level): TurnsRun {
  const spec = LEVELS[level];
  const plan = turnsPlan(song, insts.length, spec.tempo);
  const session = new TurnsSession(plan, insts, spec.tempo, { perfectMs: spec.perfectMs, latencyMs: 0 }, LEAD_S);
  const judgements: TurnsRun['judgements'] = [];
  const missed: TurnsRun['missed'] = [];
  for (const f of runOffline(audio, sampleRate, 800, (t) => session.instrumentAt(t))) {
    judgements.push(...session.push(f));
    for (const m of session.tick(f.t)) for (const index of m.missed) missed.push({ player: m.player, index });
  }
  return { summaries: session.summaries(), judgements, missed };
}

export function playTurnsOffline(song: Song, insts: Instrument[], audio: Float32Array, sampleRate: number, level: Level): RunSummary[] {
  return playTurnsDetailed(song, insts, audio, sampleRate, level).summaries;
}

/** A whole Team run, offline, through TeamSession: all players are summed on one signal, judged at `teamInstrument`. */
export function playTeamOffline(song: Song, insts: Instrument[], audio: Float32Array, sampleRate: number, level: Level): RunSummary {
  return playTeamDetailed(song, insts, audio, sampleRate, level).summary;
}

export type TeamRun = { summary: RunSummary; judgements: GradedJudgement[]; missed: number[] };

export function playTeamDetailed(song: Song, insts: Instrument[], audio: Float32Array, sampleRate: number, level: Level): TeamRun {
  const spec = LEVELS[level];
  const session = new TeamSession(song, insts, spec.tempo, { perfectMs: spec.perfectMs, latencyMs: 0 }, LEAD_S);
  const judgements: GradedJudgement[] = [];
  const missed: number[] = [];
  for (const f of runOffline(audio, sampleRate, 800, session.instrument)) {
    judgements.push(...session.push(f));
    missed.push(...session.tick(f.t));
  }
  return { summary: session.summary(), judgements, missed };
}

export type DuetRun = {
  summaries: RunSummary[];
  judgements: { part: number; j: GradedJudgement }[];
  missed: { part: number; index: number }[];
};

/**
 * A whole Duet run, offline, through DuetSession: 4096-sample buffers with hop 800 (one 60 fps frame at
 * 48 kHz), t0 = LEAD_S. `parts[p]` is played on `insts[p]`; render each player from `fitOctaves(parts[p], insts[p]).song`.
 */
export function playDuetDetailed(parts: Song[], insts: Instrument[], audio: Float32Array, sampleRate: number, level: Level): DuetRun {
  const spec = LEVELS[level];
  const session = new DuetSession(parts, insts, spec.tempo, { perfectMs: spec.perfectMs, latencyMs: 0 }, LEAD_S);
  const judgements: DuetRun['judgements'] = [];
  const missed: DuetRun['missed'] = [];
  for (const { buf, t } of slideBuffers(audio, sampleRate, FRAME_N, 800)) {
    judgements.push(...session.push(buf, sampleRate, t));
    for (const m of session.tick(t)) for (const index of m.missed) missed.push({ part: m.part, index });
  }
  return { summaries: session.summaries(), judgements, missed };
}

export function playDuetOffline(parts: Song[], insts: Instrument[], audio: Float32Array, sampleRate: number, level: Level): RunSummary[] {
  return playDuetDetailed(parts, insts, audio, sampleRate, level).summaries;
}
