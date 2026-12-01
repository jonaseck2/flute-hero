/**
 * Ear mode (spec "Ear mode"): echo items on a 1-up / 1-down staircase of 8 rungs. The synth plays a short phrase and
 * the player plays it back. `EchoRun` judges it with Practice (pitch order, timing ignored) through the evidence path.
 */
import { NoteTracker, type TrackEvent } from '../audio/tracker';
import type { AnalysedFrame } from '../audio/analyse';
import { Practice } from '../game/practice';
import type { NoteStat } from '../game/weakness';
import { RunToneLog } from '../ui/toneModel';
import type { Instrument } from '../song/instruments';
import type { Note, Song, TimeSig } from '../song/types';
import type { SkillId } from './skills';

export const ECHO_TIMEOUT_S = 12;
export const ECHO_RUNG_COUNT = 8;
const BPM = 72;

/** Small deterministic generator (mulberry32). */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pitches for `lengths.length` notes: a target at every third position (cycling `targets`), the rest from `others`, no repeat of the previous pitch. */
function pitches(seed: number, count: number, targets: number[], others: number[]): number[] {
  const r = rng(seed);
  const out: number[] = [];
  let t = 0;
  for (let i = 0; i < count; i++) {
    let m: number;
    if (i % 3 === 1) m = targets[t++ % targets.length]!;
    else {
      const pool = others.filter((o) => o !== out[i - 1]);
      m = pool[Math.floor(r() * pool.length)]!;
    }
    out.push(m);
  }
  return out;
}

function build(rung: number, seed: number, lengths: number[], midis: number[], timeSig: TimeSig = [4, 4]): Song {
  let beat = 0;
  const notes: Note[] = lengths.map((beats, i) => {
    const n = { midi: midis[i]!, beat, beats };
    beat += beats;
    return n;
  });
  return {
    id: `echo-${rung}-${seed}`, title: 'Echo', bpm: BPM, notes, timeSig, pickupBeats: 0, keySig: 0, source: 'library', createdAt: 0,
  };
}

export type EchoRung = { nodes: SkillId[]; pool: number[]; make(seed: number): Song };

const PLAIN = [1, 1, 2, 1, 1, 2];
const EIGHT = [1, 1, 1, 1, 1, 1, 1, 1];

function rung(index: number, nodes: SkillId[], targets: number[], others: number[], lengths: number[] = PLAIN, timeSig?: TimeSig): EchoRung {
  return {
    nodes,
    pool: [...new Set([...targets, ...others])],
    make: (seed) => build(index, seed, lengths, pitches(seed, lengths.length, targets, others), timeSig),
  };
}

export const ECHO_RUNGS: EchoRung[] = [
  rung(0, ['N1'], [69], [67, 71], EIGHT),
  rung(1, ['N5'], [62], [67, 69], PLAIN),
  rung(2, ['N7'], [66], [67, 69], PLAIN),
  rung(3, ['N11'], [76], [67, 69, 71], PLAIN),
  rung(4, ['R4'], [71, 72], [67, 69], [1.5, 0.5, 1.5, 0.5, 2, 2]),
  rung(5, ['M2'], [71], [67, 69], [1, 0.5, 1, 0.5, 1, 0.5, 1, 0.5], [6, 8]),
  rung(6, ['N8', 'N9'], [65, 70], [67, 69], PLAIN),
  rung(7, ['N10'], [73], [71, 74], PLAIN),
];

/** 1 up after an item played back, 1 down after a miss, clamped 0 to 7. */
export function nextRung(rungIndex: number, ok: boolean): number {
  return Math.max(0, Math.min(ECHO_RUNG_COUNT - 1, rungIndex + (ok ? 1 : -1)));
}

/**
 * One item played back. Frames go through NoteTracker, Practice and RunToneLog, as playScreen does for a Practice run.
 * The clock starts at the first frame; an item not finished ECHO_TIMEOUT_S later has missed.
 */
export class EchoRun {
  private tracker: NoteTracker;
  private practice: Practice;
  private log: RunToneLog;
  private startT: number | null = null;
  private lastT = 0;
  constructor(readonly song: Song, inst: Pick<Instrument, 'range'>, shift = 0) {
    this.tracker = new NoteTracker({ range: inst.range });
    this.practice = new Practice(song);
    this.log = new RunToneLog(song.notes, shift);
  }
  get done(): boolean {
    return this.practice.done;
  }
  /** True once ECHO_TIMEOUT_S have passed without every note played. */
  expired(t: number): boolean {
    return !this.done && this.startT !== null && t - this.startT > ECHO_TIMEOUT_S;
  }
  /** Feeds one mic frame. Returns false when the frame arrived after the timeout (it is ignored). */
  push(f: AnalysedFrame): boolean {
    this.startT ??= f.t;
    this.lastT = f.t;
    if (this.done || this.expired(f.t)) return false;
    const events = this.tracker.push(f);
    this.log.onEnded(this.tracker.endedFrames());
    for (const e of events) this.onEvent(e);
    return true;
  }
  private onEvent(e: TrackEvent): void {
    if (e.type === 'release') this.log.onRelease();
    const j = this.practice.onEvent(e);
    if (!j) {
      if (e.type === 'onset') this.log.onWrong();
      return;
    }
    if (j.kind === 'hit') this.log.onHit(j.index, j.grade, null, j.firstTry, e.type === 'onset' && e.slur === true);
    else this.log.onWrong();
  }
  /** Note stats of the item. Notes not reached have no grade, so E1 reads a miss. */
  stats(): NoteStat[] {
    this.log.onEnded(this.tracker.heldFrames());
    return this.log.stats('practice');
  }
  /** Index of the first note never reached, or undefined when all were. 0 means silence. */
  unreachedFrom(): number | undefined {
    const i = this.log.stats('practice').findIndex((s) => s.grade === null);
    return i < 0 ? undefined : i;
  }
  /** Played back completely and every note on its first try. */
  get ok(): boolean {
    return this.done && this.practice.result().firstTry === this.song.notes.length;
  }
  get elapsedS(): number {
    return this.startT === null ? 0 : this.lastT - this.startT;
  }
}
