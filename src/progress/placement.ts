/**
 * Explorer placement (spec: docs/plans/archive/2026-12-01-progression-design.md, "Explorer"): four steps that place a player on
 * the skill map. 1 range sweep, 2 echo ladder, 3 a tune the player knows, 4 a sight-read. `place` turns the four
 * results into credited nodes and a station. A skipped or silent step is a null or an empty list and credits nothing.
 */
import type { AnalysedFrame } from '../audio/analyse';
import { NoteTracker, type Frame, type TrackEvent } from '../audio/tracker';
import { LEVELS } from '../game/levels';
import { PlayAlong } from '../game/playalong';
import { toneOf, type ToneSample } from '../game/tone';
import { DT_LIMIT, type NoteStat } from '../game/weakness';
import { LIBRARY } from '../library/songs';
import { estimateBpm, quantize } from '../record/quantize';
import { segment } from '../record/segment';
import { deriveKeySig } from '../song/keySig';
import type { Instrument } from '../song/instruments';
import type { Song } from '../song/types';
import type { Store } from '../storage/store';
import { RunToneLog, statsShift } from '../ui/toneModel';
import { ECHO_RUNGS, type EchoRun } from './echo';
import { known, nodesOfNote, pitchNodes, skillRunInput } from './evidence';
import type { SkillId } from './skills';
import { STATION_COUNT, STATIONS, creditNodes, exerciseById, stationExercises, stationOf } from './stations';

/** Step 1: a note counts when held this long without a squeak. */
export const SWEEP_HOLD_S = 0.3;
/** Step 1 length. */
export const SWEEP_S = 20;
/** Step 2 length: items on the staircase. */
export const ECHO_ITEMS = 6;
/** Step 3 length. */
export const TUNE_S = 45;
/** Step 3: a pitch counts when it occurs this often in the recorded tune. */
export const HEARD_MIN = 3;
/** Step 4: the sight-read is the first SIGHT_BEATS beats of the song. */
export const SIGHT_BEATS = 32;
/** Step 4: share of notes hit and share on time (within DT_LIMIT) that pass. */
export const SIGHT_PASS = 0.85;
const EPS = 1e-6;

/** The diatonic note nodes and the pitches that must lie inside the swept range to credit them. */
const DIATONIC: [SkillId, number[]][] = [
  ['N1', [67, 69, 71]], ['N2', [72]], ['N3', [74]], ['N4', [64]], ['N5', [62]], ['N6', [60]],
  ['N11', [76]], ['N12', [77, 79]], ['N13', [81]],
];

export type PlacementResult = {
  range: { low: number; high: number } | null;
  echo: { rung: number; ok: boolean }[];
  heard: number[];
  /** `nodes`: each node's own hit and on-time share over the excerpt notes that carry it. Absent: the overall rates stand for every node. */
  sight: { songId: string; hitRate: number; onTimeRate: number; nodes?: Record<string, { hit: number; onTime: number }> } | null;
};

/**
 * Lowest and highest note held SWEEP_HOLD_S or longer without a squeak. `tones[k]` is the tone of the k-th onset.
 * A note ends at the next event (onset or release). A last onset with no later event is dropped. Null when no note counts.
 */
export function rangeOf(events: TrackEvent[], tones: ToneSample[]): { low: number; high: number } | null {
  let low = Infinity;
  let high = -Infinity;
  let k = 0;
  events.forEach((e, i) => {
    if (e.type !== 'onset') return;
    const tone = tones[k++];
    const next = events[i + 1];
    if (!tone || tone.squeak || !next || next.t - e.t < SWEEP_HOLD_S - EPS) return;
    low = Math.min(low, e.midi);
    high = Math.max(high, e.midi);
  });
  return Number.isFinite(low) ? { low, high } : null;
}

/** Step 1 on the microphone frames: the tracker, one tone per note, `rangeOf` at the end. */
export class SweepRun {
  private tracker: NoteTracker;
  private events: TrackEvent[] = [];
  private tones: ToneSample[] = [];
  private startT: number | null = null;
  private lastT = 0;
  constructor(inst: Pick<Instrument, 'range'>) {
    this.tracker = new NoteTracker({ range: inst.range });
  }
  /** True once SWEEP_S have passed. */
  expired(t: number): boolean {
    return this.startT !== null && t - this.startT >= SWEEP_S;
  }
  get elapsedS(): number {
    return this.startT === null ? 0 : this.lastT - this.startT;
  }
  push(f: AnalysedFrame): void {
    this.startT ??= f.t;
    this.lastT = f.t;
    const ev = this.tracker.push(f);
    const ended = this.tracker.endedFrames();
    if (ended.length > 0) this.tones.push(toneOf(ended));
    this.events.push(...ev);
  }
  result(): { low: number; high: number } | null {
    const held = this.tracker.heldFrames();
    if (held.length === 0) return rangeOf(this.events, this.tones);
    return rangeOf([...this.events, { type: 'release', t: this.lastT }], [...this.tones, toneOf(held)]);
  }
}

/** Pitches heard at least HEARD_MIN times in a Record-pipeline result. */
export function heardNotes(song: Song): number[] {
  const count = new Map<number, number>();
  for (const n of song.notes) count.set(n.midi, (count.get(n.midi) ?? 0) + 1);
  return [...count].filter(([, c]) => c >= HEARD_MIN).map(([m]) => m).sort((a, b) => a - b);
}

/** Step 3: the recorded tune through the Record pipeline (segment, estimateBpm, quantize), as recordScreen does it. */
export function tuneSong(frames: Frame[], range?: [number, number]): Song | null {
  const raws = segment(frames, range && { range: range });
  if (raws.length < 2) return null;
  const origin = raws[0]!.t;
  const shifted = raws.map((r) => ({ ...r, t: r.t - origin }));
  const bpm = estimateBpm(shifted);
  const notes = quantize(shifted, bpm);
  return { id: 'placement-tune', title: 'Tune', bpm, notes, timeSig: [4, 4], pickupBeats: 0, keySig: deriveKeySig(notes), source: 'recorded', createdAt: 0 };
}

const noteNodes = (song: Song): Set<SkillId> => new Set(creditNodes(song).filter((id) => id[0] === 'N'));

/** The first SIGHT_BEATS beats of a song. */
export function excerpt(song: Song): Song {
  return { ...song, notes: song.notes.filter((n) => n.beat + n.beats <= SIGHT_BEATS + EPS) };
}

/**
 * The sight-read: the highest-station library song whose note nodes are all credited (the earliest of equals).
 * With no such song, the exercise of the highest station that fits, else the first exercise of station 1. Returns the excerpt.
 */
export function sightSong(credited: SkillId[]): Song {
  const have = new Set(credited);
  const fits = (s: Song): boolean => s.notes.length > 0 && [...noteNodes(s)].every((id) => have.has(id));
  const best = (songs: Song[]): Song | null =>
    songs.filter(fits).reduce<Song | null>((b, s) => (b === null || stationOf(s) > stationOf(b) ? s : b), null);
  const exercises = Array.from({ length: STATION_COUNT }, (_, i) => stationExercises(i + 1)).flat();
  return excerpt(best(LIBRARY) ?? best(exercises) ?? stationExercises(1)[0]!);
}

const sightById = (id: string): Song | null => LIBRARY.find((s) => s.id === id) ?? exerciseById(id);

const isRhythm = (id: SkillId): boolean => id[0] === 'R' || id[0] === 'M';
/** The station that teaches a node (its place in the progression's order). Nodes no station teaches: 0. */
const stationOfNode = (id: SkillId): number => STATIONS.find((s) => s.done.includes(id))?.n ?? 0;

/** Hit and on-time share of a sight-read. Null when no note was graded (silence), so nothing is judged. */
export function sightRates(stats: NoteStat[], songId: string): PlacementResult['sight'] {
  if (stats.length === 0 || stats.every((s) => s.grade === null)) return null;
  const n = stats.length;
  const hit = stats.filter((s) => s.grade !== null && s.grade !== 'close').length;
  const onTime = stats.filter((s) => s.grade !== null && s.dtMs !== null && Math.abs(s.dtMs) <= DT_LIMIT).length;
  const full = sightById(songId);
  const ex = full ? excerpt(full) : null;
  const acc: Record<string, { n: number; hit: number; timed: number; onTime: number }> = {};
  if (ex) {
    stats.forEach((st, i) => {
      if (i >= ex.notes.length) return;
      const h = st.grade !== null && st.grade !== 'close' ? 1 : 0;
      const o = st.grade !== null && st.dtMs !== null && Math.abs(st.dtMs) <= DT_LIMIT ? 1 : 0;
      const ids = nodesOfNote(ex, i);
      // A late note is charged only to its most advanced rhythm nodes (the latest station): R7 for a syncopated
      // whole beat that is also R1, R5 for a sixteenth pickup that is also R3. An on-time note counts for every node.
      const top = Math.max(0, ...ids.filter(isRhythm).map(stationOfNode));
      for (const id of ids) {
        const a = (acc[id] ??= { n: 0, hit: 0, timed: 0, onTime: 0 });
        a.n++; a.hit += h;
        if (o === 1 || !isRhythm(id) || stationOfNode(id) === top) { a.timed++; a.onTime += o; }
      }
    });
  }
  const nodes: Record<string, { hit: number; onTime: number }> = {};
  // a node whose every note was charged to a more advanced node has no timing of its own: the overall share stands
  for (const [id, a] of Object.entries(acc)) nodes[id] = { hit: a.hit / a.n, onTime: a.timed > 0 ? a.onTime / a.timed : onTime / n };
  return { songId, hitRate: hit / n, onTimeRate: onTime / n, nodes };
}

/** Step 4 on the microphone frames: Easy Play-along without Listen, through the one evidence path. `t0` = clock seconds at beat 0. */
export class SightRun {
  private tracker: NoteTracker;
  private engine: PlayAlong;
  private log: RunToneLog;
  private latencyS: number;
  constructor(readonly song: Song, inst: Pick<Instrument, 'range'>, private t0: number, shift = 0, latencyMs = 0) {
    this.tracker = new NoteTracker({ range: inst.range });
    this.engine = new PlayAlong(song, LEVELS.easy.tempo, { perfectMs: LEVELS.easy.perfectMs, latencyMs });
    this.log = new RunToneLog(song.notes, shift);
    this.latencyS = latencyMs / 1000;
  }
  push(f: AnalysedFrame): void {
    const events = this.tracker.push(f);
    this.log.onEnded(this.tracker.endedFrames());
    for (const e of events) {
      if (e.type === 'release') this.log.onRelease();
      const j = this.engine.onEvent(e, e.t - this.t0);
      if (!j) {
        if (e.type === 'onset') this.log.onWrong();
        continue;
      }
      if (j.kind === 'hit' || (j.kind === 'close' && j.played === j.expected)) {
        const dtMs = Math.round((e.t - this.t0 - this.latencyS - this.engine.noteTime(j.index)) * 1000);
        this.log.onHit(j.index, j.grade, dtMs, j.firstTry, e.type === 'onset' && e.slur === true);
      } else this.log.onWrong();
    }
    this.engine.tick(f.t - this.t0);
  }
  done(t: number): boolean {
    return this.engine.done(t - this.t0);
  }
  stats(): NoteStat[] {
    this.log.onEnded(this.tracker.heldFrames());
    return this.log.stats('playalong');
  }
  get stars(): number {
    return this.engine.result().stars;
  }
}

/** Nodes credited by the four results (the spec's rules), and the station. */
export function place(r: PlacementResult): { credited: SkillId[]; station: number } {
  const out = new Set<SkillId>();
  if (r.range) for (const [id, pitches] of DIATONIC) if (pitches.every((m) => m >= r.range!.low && m <= r.range!.high)) out.add(id);
  for (const item of r.echo) if (item.ok) for (const id of ECHO_RUNGS[item.rung]?.nodes ?? []) if (id[0] === 'N') out.add(id);
  for (const m of r.heard) for (const id of pitchNodes(m)) out.add(id);
  const full = r.sight ? sightById(r.sight.songId) : null;
  const passed = !!r.sight && !!full && r.sight.hitRate >= SIGHT_PASS && r.sight.onTimeRate >= SIGHT_PASS;
  let withheld = false;
  if (passed) {
    for (const id of creditNodes(excerpt(full!))) {
      const own = r.sight!.nodes?.[id];
      // a rhythm or meter node is judged on its own notes' timing, a pitch node on its own notes' hits
      const share = own ? (isRhythm(id) ? own.onTime : own.hit) : 1;
      if (share >= SIGHT_PASS) out.add(id);
      else withheld = true;
    }
    out.add('E2');
  }
  let station: number;
  if (full && !withheld) station = stationOf(full) + (passed ? 1 : 0);
  else station = STATIONS.find((s) => !s.done.every((id) => out.has(id)))?.n ?? STATION_COUNT + 1;
  return { credited: [...out], station };
}

/** Writes the placement credits (never over an existing one) and marks the check as run. */
export function applyPlacement(store: Store, r: PlacementResult, soprano = true): { credited: SkillId[]; station: number } {
  const placed = place(r);
  store.updateProgression((p) => {
    if (soprano) for (const id of placed.credited) if (!known(p, id)) p.credited[id] = 'placement';
    p.placed = true;
  });
  return placed;
}

/**
 * An echo item passes when it is played back completely, every note on its first try and without a squeak. A squeaked
 * note proves nothing about that fingering, so it neither credits the node nor moves the staircase up.
 */
export const echoPassed = (r: EchoRun): boolean => r.ok && r.stats().every((s) => !s.squeak);

/** An echo item of the ladder goes through the evidence like an Ear item. A timed-out item records only the notes reached; silence records nothing. */
export function recordEchoItem(store: Store, r: EchoRun, fitShift: number, date: string): void {
  const unreached = r.ok ? undefined : r.unreachedFrom();
  const run = skillRunInput(r.song, r.stats(), statsShift(0, fitShift, false), {
    mode: 'practice', level: 'medium', tempo: 0, stars: 0, listened: true, ear: true, date,
    ...(unreached === undefined ? {} : { unreachedFrom: unreached }),
  });
  store.recordSkillRun(run.song, run.stats, run.meta);
}

/** The sight-read goes through the evidence as an Easy Play-along without Listen (rhythm nodes and E2). Silence records nothing. Returns the rates. */
export function recordSight(store: Store, r: SightRun, fitShift: number, date: string): PlacementResult['sight'] {
  const stats = r.stats();
  const rates = sightRates(stats, r.song.id);
  if (!rates) return null;
  const run = skillRunInput(r.song, stats, statsShift(0, fitShift, false), {
    mode: 'playalong', level: 'easy', tempo: LEVELS.easy.tempo, stars: r.stars, listened: false, date,
  });
  store.recordSkillRun(run.song, run.stats, run.meta);
  return rates;
}
