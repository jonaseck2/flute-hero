import { NoteTracker } from '../audio/tracker';
import type { InstrumentAt } from '../audio/analyse';
import type { AnalysedFrame } from '../audio/analyse';
import { fitOctaves, type Instrument } from '../song/instruments';
import type { Song } from '../song/types';
import { PlayAlong, type GradedJudgement, type PlayAlongOptions, type RunSummary } from './playalong';
import { splitPhrases } from './phrases';

export type { InstrumentAt };

const EPS = 1e-9;
/** A count-in lasts at least this long, so its midpoint lies ≥ 0.6 s after a phrase end, beyond PlayAlong's 0.4 s Close window. */
const COUNT_IN_MIN_S = 1.2;
// PlayAlong clamps its tempo factor to this range, and the session must use the same one.
const clampTempo = (t: number): number => Math.min(1.2, Math.max(0.5, t));

const barBeats = (song: Song): number => (song.timeSig[0] * 4) / song.timeSig[1];

/** The smallest whole number of bars lasting at least 1.2 s at `song.bpm × tempo`. */
export function countInBars(song: Song, tempo: number): number {
  const barS = (barBeats(song) * 60) / (song.bpm * clampTempo(tempo));
  return Math.max(1, Math.ceil(COUNT_IN_MIN_S / barS - EPS));
}

export type TurnsPlan = {
  /** The input with count-in bars inserted before each handover, later beats shifted. */
  song: Song;
  /** `owner[i]` is the player of `song.notes[i]`. */
  owner: number[];
  /** Tile the timeline [0, end) with boundaries at count-in midpoints. */
  segments: { player: number; fromBeat: number; toBeat: number }[];
  /** Beats where a count-in starts. */
  handovers: number[];
};

/**
 * Phrase i goes to player i mod `players`. When there are more players than phrases, the song repeats
 * from the top (with a count-in) until every player has one phrase. Each handover gets `countInBars` empty bars.
 */
export function turnsPlan(song: Song, players: number, tempo: number): TurnsPlan {
  const phrases = splitPhrases(song);
  const n = Math.max(1, players);
  const turns = Math.max(phrases.length, n);
  const sorted = [...song.notes].sort((a, b) => a.beat - b.beat);
  const countIn = countInBars(song, tempo) * barBeats(song);
  const notes: Song['notes'] = [];
  const owner: number[] = [];
  const segments: TurnsPlan['segments'] = [];
  const handovers: number[] = [];
  let cursor = 0;
  let segFrom = 0;
  for (let k = 0; k < turns && phrases.length > 0; k++) {
    const ph = phrases[k % phrases.length]!;
    if (k > 0) {
      handovers.push(cursor);
      const mid = cursor + countIn / 2;
      segments.push({ player: (k - 1) % n, fromBeat: segFrom, toBeat: mid });
      segFrom = mid;
      cursor += countIn;
    }
    for (const note of sorted) {
      if (note.beat < ph.fromBeat - EPS || note.beat >= ph.toBeat - EPS) continue;
      notes.push({ ...note, beat: note.beat - ph.fromBeat + cursor });
      owner.push(k % n);
    }
    cursor += ph.toBeat - ph.fromBeat;
  }
  if (phrases.length > 0) segments.push({ player: (turns - 1) % n, fromBeat: segFrom, toBeat: cursor });
  return { song: { ...song, notes }, owner, segments, handovers };
}

/** A player's notes (beats kept), shifted by whole octaves into their recorder's range. `indices` map into `plan.song.notes`. */
export function playerSong(plan: TurnsPlan, player: number, inst: Instrument): { song: Song; indices: number[] } {
  const fitted = fitOctaves(plan.song, inst).song;
  const indices: number[] = [];
  plan.owner.forEach((o, i) => {
    if (o === player) indices.push(i);
  });
  return { song: { ...fitted, notes: indices.map((i) => fitted.notes[i]!) }, indices };
}

/** The beat each segment's phrase starts: the end of its count-in, which the segment's start midpoint implies. */
function phraseStarts(plan: TurnsPlan): number[] {
  return plan.segments.map((g, k) => {
    if (k === 0) return 0;
    const h = plan.handovers[k - 1]!;
    return h + 2 * (g.fromBeat - h);
  });
}

/** Whole bars from `beat` until the player's next phrase starts, or null when they have none left. */
export function barsUntilTurn(plan: TurnsPlan, player: number, beat: number): number | null {
  const q = barBeats(plan.song);
  const starts = phraseStarts(plan);
  for (let k = 0; k < plan.segments.length; k++) {
    if (plan.segments[k]!.player === player && starts[k]! >= beat - EPS) {
      return Math.max(0, Math.ceil((starts[k]! - beat) / q - EPS));
    }
  }
  return null;
}

/**
 * Judges Take turns. Each frame goes only to the player whose segment contains it, so a note belongs to its
 * owner even when it comes late. Judgement and missed indices are per player: an index into that player's
 * `playerSong(...).song.notes`. `indicesOf` maps it back into `plan.song.notes`.
 */
export class TurnsSession {
  private trackers: NoteTracker[];
  private engines: PlayAlong[];
  private idx: number[][];
  private spb: number;
  private segment = -1;

  /** `t` is frame-clock seconds and `t0` the clock time of beat 0. */
  constructor(private plan: TurnsPlan, private insts: Instrument[], tempo: number, opts: PlayAlongOptions, private t0: number) {
    const players = Math.max(-1, ...plan.owner, ...plan.segments.map((g) => g.player)) + 1;
    if (insts.length < players) throw new Error(`TurnsSession: the plan has ${players} players but only ${insts.length} instruments`);
    this.spb = 60 / (plan.song.bpm * clampTempo(tempo));
    this.trackers = [];
    this.engines = [];
    this.idx = [];
    insts.forEach((inst, p) => {
      const ps = playerSong(plan, p, inst);
      this.trackers.push(new NoteTracker({ range: inst.range }));
      this.engines.push(new PlayAlong(ps.song, tempo, opts));
      this.idx.push(ps.indices);
    });
  }

  indicesOf(player: number): number[] {
    return this.idx[player] ?? [];
  }

  private segmentAt(t: number): number {
    const beat = (t - this.t0) / this.spb;
    const segs = this.plan.segments;
    for (let k = 0; k < segs.length; k++) if (beat < segs[k]!.toBeat) return k;
    return Math.max(0, segs.length - 1);
  }

  activePlayer(t: number): number {
    return this.plan.segments[this.segmentAt(t)]?.player ?? 0;
  }

  instrumentAt(t: number): Instrument {
    return this.insts[this.activePlayer(t)]!;
  }

  push(f: AnalysedFrame): { player: number; j: GradedJudgement }[] {
    const player = this.activePlayer(f.t);
    const segment = this.segmentAt(f.t);
    if (segment !== this.segment) {
      // A new segment starts: the tracker's pending state from the player's last segment is stale.
      this.segment = segment;
      this.trackers[player] = new NoteTracker({ range: this.insts[player]!.range });
    }
    const out: { player: number; j: GradedJudgement }[] = [];
    for (const e of this.trackers[player]!.push(f)) {
      const j = this.engines[player]!.onEvent(e, e.t - this.t0);
      if (j) out.push({ player, j });
    }
    return out;
  }

  tick(t: number): { player: number; missed: number[] }[] {
    const out: { player: number; missed: number[] }[] = [];
    this.engines.forEach((en, player) => {
      const missed = en.tick(t - this.t0);
      if (missed.length > 0) out.push({ player, missed });
    });
    return out;
  }

  done(t: number): boolean {
    return this.engines.every((en) => en.done(t - this.t0));
  }

  summaries(): RunSummary[] {
    return this.engines.map((en) => en.summary());
  }
}
