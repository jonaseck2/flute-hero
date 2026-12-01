/**
 * The Path: 13 stations (spec: docs/plans/archive/2026-12-01-progression-design.md, "Station table"), song credit,
 * the first-launch backfill and the generated skill exercises.
 */
import { makeDrill, type Drill, type WeaknessInput } from '../game/drills';
import { LIBRARY } from '../library/songs';
import { currentInstrument } from '../features';
import { fitSong } from '../song/instruments';
import { parseMelody } from '../song/notation';
import { effectiveSong, userShift } from '../song/transpose';
import type { Note, Song, TimeSig } from '../song/types';
import { statsShift } from '../ui/toneModel';
import { localIsoDate } from '../ui/playModel';
import type { Progression, Store } from '../storage/store';
import { known, nodesOfNote, requirements, skillRunInput, type RunMeta } from './evidence';
import type { SkillId } from './skills';

export type Station = { n: number; title: string; done: SkillId[]; intermission: Drill['kind'] | 'echo' };

/** `done` = "Done when known". Intermission kinds: needle and soft-air work are 'air', pair work is 'transition'. */
export const STATIONS: Station[] = [
  { n: 1, title: 'B A G', done: ['N1', 'R1', 'T1'], intermission: 'echo' },
  { n: 2, title: 'C and D', done: ['N2', 'N3'], intermission: 'air' },
  { n: 3, title: 'Low E and D', done: ['N4', 'N5'], intermission: 'air' },
  { n: 4, title: 'Eighths and pickup', done: ['R2', 'R3'], intermission: 'tonguing' },
  { n: 5, title: 'High E', done: ['N11'], intermission: 'transition' },
  { n: 6, title: '3/4 time', done: ['M1'], intermission: 'echo' },
  { n: 7, title: 'F sharp', done: ['N7'], intermission: 'air' },
  { n: 8, title: 'Dotted quarter', done: ['R4'], intermission: 'dotted' },
  { n: 9, title: '6/8 time', done: ['M2'], intermission: 'echo' },
  { n: 10, title: 'Sixteenths', done: ['R5', 'R6'], intermission: 'crisp' },
  { n: 11, title: 'Low C, F, B flat', done: ['N6', 'N8', 'N9', 'N12'], intermission: 'transition' },
  { n: 12, title: 'C sharp, high A, slurs', done: ['N10', 'N13', 'T4'], intermission: 'transition' },
  { n: 13, title: 'Syncopation', done: ['R7'], intermission: 'echo' },
];
export const STATION_COUNT = STATIONS.length;

/** Nodes a station has introduced: its own and every earlier one. */
function cumulative(n: number): Set<SkillId> {
  const out = new Set<SkillId>();
  for (const s of STATIONS) if (s.n <= n) for (const id of s.done) out.add(id);
  return out;
}

/** The note, rhythm and meter nodes a song needs (N*, R*, M*). Placement uses these. */
export const requires = (song: Song): SkillId[] => requirements(song);

/** What a good run credits: `requires`, plus T1 where the song has it (station 1 has no other route). T4 comes only from slur evidence. */
export function creditNodes(song: Song): SkillId[] {
  const out = new Set<SkillId>(requires(song));
  song.notes.forEach((_, i) => {
    for (const id of nodesOfNote(song, i)) if (id === 'T1') out.add(id);
  });
  return [...out];
}

/** The first station whose cumulative nodes cover what the song requires. A song needing nothing sits at 1. */
export function stationOf(song: Song): number {
  const need = requires(song);
  for (const s of STATIONS) {
    const have = cumulative(s.n);
    if (need.every((id) => have.has(id))) return s.n;
  }
  return STATION_COUNT;
}

// ---------- Exercises ----------

type Etude = { src: string; timeSig?: TimeSig; keySig?: number };
type Plan = { etude: Etude; ex: [WeaknessInput, WeaknessInput]; pickup?: [number, number]; slurPairs?: 1 | 2 };

const note = (midi: number): WeaknessInput => ({ kind: 'note', midi });
const pair = (from: number, to: number): WeaknessInput => ({ kind: 'transition', from, to });
const rhythm = (noteBeats: number): WeaknessInput => ({ kind: 'rhythm', noteBeats });

/** One 4-bar etude per station, from its new notes and lengths, and two drills over it. Midi: G4 67, B4 71, C5 72, D5 74, E5 76. */
const PLANS: Plan[] = [
  { etude: { src: 'G4:1 A4:1 B4:2 | B4:1 A4:1 G4:2 | G4:1 B4:1 A4:1 G4:1 | A4:1 B4:1 G4:2' }, ex: [note(71), pair(67, 71)] },
  { etude: { src: 'G4:1 A4:1 C5:1 D5:1 | D5:2 C5:1 A4:1 | G4:1 C5:1 D5:1 C5:1 | A4:1 B4:1 D5:2' }, ex: [note(74), pair(72, 74)] },
  { etude: { src: 'G4:1 E4:1 D4:2 | E4:1 G4:1 D4:2 | A4:1 E4:1 D4:1 E4:1 | G4:1 D4:1 E4:2' }, ex: [note(62), pair(64, 62)] },
  { etude: { src: 'G4:0.5 A4:0.5 B4:1 A4:0.5 G4:0.5 A4:1 | B4:0.5 A4:0.5 G4:1 A4:0.5 B4:0.5 A4:1 | G4:1 A4:1 B4:1 A4:1 | G4:4' }, ex: [rhythm(0.5), { kind: 'tonguing', midi: 69 }], pickup: [0, 0.5] },
  { etude: { src: 'G4:1 A4:1 D5:1 E5:1 | E5:2 D5:1 B4:1 | G4:1 E5:1 D5:1 E5:1 | D5:1 C5:1 E5:2' }, ex: [note(76), pair(74, 76)] },
  { etude: { src: 'G4:1 A4:1 B4:1 | C5:2 B4:1 | A4:1 B4:1 G4:1 | A4:3', timeSig: [3, 4] }, ex: [rhythm(1), rhythm(2)] },
  { etude: { src: 'G4:1 A4:1 B4:1 F#4:1 | G4:2 F#4:1 A4:1 | B4:1 A4:1 F#4:1 G4:1 | F#4:1 G4:3', keySig: 1 }, ex: [note(66), pair(66, 67)] },
  { etude: { src: 'G4:1.5 A4:0.5 B4:1 A4:1 | G4:1.5 A4:0.5 B4:1.5 A4:0.5 | B4:1 A4:1 G4:2 | A4:1.5 B4:0.5 G4:2' }, ex: [rhythm(0.5), rhythm(1)] },
  { etude: { src: 'G4:1.5 A4:1.5 | B4:1.5 A4:0.5 G4:0.5 A4:0.5 | G4:1 A4:0.5 B4:1 A4:0.5 | G4:3', timeSig: [6, 8] }, ex: [rhythm(0.5), rhythm(1)] },
  { etude: { src: 'G4:0.75 A4:0.25 B4:0.75 A4:0.25 G4:0.75 A4:0.25 B4:0.75 A4:0.25 | G4:0.25 A4:0.25 B4:0.25 A4:0.25 G4:2 | G4:4 | A4:4' }, ex: [{ kind: 'dotted' }, { kind: 'crisp', midi: 71 }] },
  { etude: { src: 'G4:1 C4:1 F4:1 Bb4:1 | F5:1 G5:1 F5:1 G4:1 | A4:1 Bb4:1 F4:1 C4:1 | G5:2 F5:2', keySig: -1 }, ex: [note(60), pair(70, 77)] },
  { etude: { src: 'D5:1 C#5:1 A4:1 B4:1 | C#5:1 D5:1 A5:1 G5:1 | E5:1 C#5:1 A5:2 | D5:1 A4:1 C#5:2', keySig: 2 }, ex: [note(73), pair(79, 81)], slurPairs: 2 },
  { etude: { src: 'G4:0.5 A4:1 B4:1 A4:1 G4:0.5 | G4:0.5 B4:1 A4:1 G4:1 A4:0.5 | B4:1 G4:1 A4:1 B4:1 | A4:0.5 B4:1 G4:2 A4:0.5' }, ex: [rhythm(0.5), rhythm(2)] },
];

const BPM = 72;

/** Notes `slur: true` on every second note: slur pairs (the first of each pair is tongued). */
const withSlurs = (notes: Note[]): Note[] => notes.map((n, i) => (i % 2 === 1 ? { ...n, slur: true } : n));

/** The two exercises of station n, deterministic. Ids `ex-<n>-1` and `ex-<n>-2`. Empty for an n outside 1..13. */
export function stationExercises(n: number): Song[] {
  const plan = PLANS[n - 1];
  if (!plan) return [];
  const source: Song = {
    id: `etude-${n}`, title: STATIONS[n - 1]!.title, bpm: BPM, notes: parseMelody(plan.etude.src),
    timeSig: plan.etude.timeSig ?? [4, 4], pickupBeats: 0, keySig: plan.etude.keySig ?? 0, source: 'library', createdAt: 0,
  };
  return plan.ex.map((w, k) => {
    const drill = makeDrill(w, source).song!;
    const slurred = plan.slurPairs === k + 1;
    return {
      ...drill,
      id: `ex-${n}-${k + 1}`,
      title: slurred ? `${drill.title}, slurred` : drill.title,
      notes: slurred ? withSlurs(drill.notes) : drill.notes,
      pickupBeats: plan.pickup?.[k] ?? 0,
      libraryId: `ex-${n}-${k + 1}`,
    };
  });
}

export const isExerciseId = (id: string): boolean => /^ex-\d+-[12]$/.test(id);

/** The exercise with this id, or null. */
export function exerciseById(id: string): Song | null {
  const m = /^ex-(\d+)-([12])$/.exec(id);
  if (!m) return null;
  return stationExercises(Number(m[1]))[Number(m[2]) - 1] ?? null;
}

// ---------- Credit, stamps ----------

const CREDIT_LEVELS: string[] = ['medium', 'hard'];

/**
 * The song credit rule: a run at Medium or Hard with at least 2 stars, in either mode, credits what the song needs
 * (`creditNodes`). Mutates `p`. Returns the nodes credited now. Ear and placement items credit nothing.
 * `as` names the source: 'song' for a live run, 'backfill' for stored runs.
 */
export function creditRun(p: Progression, song: Song, meta: RunMeta, as: 'song' | 'backfill' = 'song'): SkillId[] {
  if (meta.ear || meta.stars < 2 || !CREDIT_LEVELS.includes(meta.level)) return [];
  const added: SkillId[] = [];
  for (const id of creditNodes(song)) {
    if (known(p, id)) continue;
    p.credited[id] = as;
    added.push(id);
  }
  return added;
}

/** Every node of the station is known (mastered or credited). */
export const stationDone = (p: Progression, n: number): boolean => {
  const s = STATIONS[n - 1];
  return !!s && s.done.every((id) => known(p, id));
};

/** The first station not done; STATION_COUNT + 1 when all are. */
export function currentStation(p: Progression): number {
  for (const s of STATIONS) if (!stationDone(p, s.n)) return s.n;
  return STATION_COUNT + 1;
}

/** Stamps every finished station that has none yet. Stamps are never removed. Returns the stations stamped now. */
export function stampDone(p: Progression, date: string): number[] {
  const out: number[] = [];
  for (const s of STATIONS) {
    if (p.stamps[s.n] === undefined && stationDone(p, s.n)) {
      p.stamps[s.n] = date;
      out.push(s.n);
    }
  }
  return out;
}

/** Stations stamped in `after` and not in `before`. */
export const newStamps = (before: Progression, after: Progression): number[] =>
  Object.keys(after.stamps).map(Number).filter((n) => before.stamps[n] === undefined).sort((a, b) => a - b);

// ---------- Backfill ----------

/**
 * Once per store (`backfilled`): song credit for every song with a stored Medium or Hard run of at least 2 stars,
 * then every stored NoteStat run replayed through the evidence (dated today, which counts as one date), but only while
 * the evidence map is empty. Does nothing while `progression` is off or the instrument is not soprano. Stored runs carry no mode, so a run with any Play-along note replays as Play-along.
 */
export function backfill(store: Store): void {
  if (!store.getSettings().features.progression || store.getProgression().backfilled) return;
  const today = localIsoDate(new Date());
  const inst = currentInstrument(store);
  if (inst.id !== 'soprano') return;
  const songs = store.listSongs();
  store.updateProgression((p) => {
    for (const song of songs) {
      for (const level of ['medium', 'hard'] as const) {
        const best = store.getRuns(song.id, level).reduce((m, r) => Math.max(m, r.stars), 0);
        if (best >= 2) creditRun(p, song, { mode: 'practice', level, tempo: 0, stars: best, listened: true, date: today }, 'backfill');
      }
    }
  });
  const hasEvidence = Object.values(store.getProgression().evidence).some((e) => e && e.n > 0);
  if (!hasEvidence) for (const stored of songs) {
    const fit = fitSong(effectiveSong(store, stored), inst);
    for (const stats of store.getRunStats(stored.id)) {
      const mode = stats.some((s) => s.dtMs !== null) ? 'playalong' : 'practice';
      // listened: true and tempo 0 keep E2 and P1 out: nothing says how those runs were played.
      const run = skillRunInput(fit.song, stats, statsShift(userShift(store, stored), fit.shift, false),
        { mode, level: 'medium', tempo: 0, stars: 0, listened: true, date: today });
      store.recordSkillRun(run.song, run.stats, run.meta);
    }
  }
  store.updateProgression((p) => {
    stampDone(p, today);
    p.backfilled = true;
  });
}

// ---------- Review song ----------

const DAY_MS = 86_400_000;

/**
 * One song from the stations before n, rotating by date. Library songs first; while none is placed there,
 * the exercises of the earlier stations stand in. Null for station 1.
 */
export function reviewSong(n: number, isoDate: string): Song | null {
  if (n <= 1) return null;
  const lib = LIBRARY.filter((s) => stationOf(s) < n);
  const pool = lib.length > 0 ? lib : Array.from({ length: Math.min(n - 1, STATION_COUNT) }, (_, i) => stationExercises(i + 1)).flat();
  if (pool.length === 0) return null;
  const day = Math.floor(Date.parse(`${isoDate}T00:00:00Z`) / DAY_MS);
  return pool[((day % pool.length) + pool.length) % pool.length] ?? null;
}
