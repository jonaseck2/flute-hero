import type { Song, Mode, Result } from '../song/types';
import { LIBRARY } from '../library/songs';
import { isValidSong } from '../song/validate';
import { MAX_TRANSPOSE } from '../song/constants';
import { defaultFeatures, FEATURE_IDS, type FeatureId } from '../features';
import { MAX_PIANO_CENTS } from '../piano/limits';
import { INSTRUMENTS, type InstrumentId } from '../song/instruments';
import type { Level } from '../game/levels';
import { DRUM_VOLUME_CAP } from '../audio/drumConfig';
import { MILESTONES } from '../game/goals';
import { DAYS_KEPT, RECENT_N, type SkillId } from '../progress/config';
import { isSkillId } from '../progress/skills';
import { occurrences, addOccurrences, type RunMeta } from '../progress/evidence';
import { creditRun, stampDone } from '../progress/stations';
import { ECHO_RUNG_COUNT } from '../progress/echo';
import { MAX_RUNS, type NoteStat } from '../game/weakness';
import {
  insertRun, counts, nextMastery, DEFAULT_GOAL, GOAL_MINUTES, THEMES, LATENCY_LIMIT, TOP_N,
  weekStart, type Run, type Goal,
} from '../game/progress';

export type Player = { id: string; initial: string; hue: number; instrument: InstrumentId };
export const MAX_PLAYERS = 6;
/** Six hues in 35-299, never red. */
export const PLAYER_HUES: number[] = [210, 150, 40, 280, 180, 70];
export type ProgressEntry = { best: Result; last: Result; plays: number };
export interface Store {
  persistent: boolean;
  listSongs(): Song[];
  /** False (nothing stored) when the song would not survive a reload. */
  saveSong(s: Song): boolean;
  deleteSong(id: string): void;
  getProgress(songId: string, mode: Mode): ProgressEntry | undefined;
  recordResult(songId: string, mode: Mode, r: Result): { improvedBy: number };
  getLevel(songId: string): Level;
  setLevel(songId: string, l: Level): void;
  getRuns(songId: string, l: Level): Run[];
  getMastery(songId: string, l: Level): number;
  recordRun(songId: string, l: Level, run: Run, mastery: number, levelTempo: number): { rank: number | null; masteryRose: number };
  addPracticeSeconds(isoDate: string, s: number): void;
  getPracticeSeconds(): Record<string, number>;
  getSettings(): Settings;
  setSettings(p: Partial<Omit<Settings, 'features'>> & { features?: Partial<Record<FeatureId, boolean>> }): void;
  getThemes(): string[];
  unlockTheme(t: string): void;
  offerShown(songId: string, l: Level): boolean;
  markOffer(songId: string, l: Level): void;
  /** Monday (ISO date) of the week a surprise theme last unlocked, or null. */
  getLastThemeUnlockWeek(): string | null;
  setLastThemeUnlockWeek(weekStartIso: string): void;
  /** Per-note stats of one run; the last 10 runs per song are kept. */
  addRunStats(songId: string, stats: NoteStat[]): void;
  getRunStats(songId: string): NoteStat[][];
  /** Key shift in semitones the user chose for a song (-12..12, 0 when unset). Progress is shared across keys. */
  getTranspose(songId: string): number;
  setTranspose(songId: string, k: number): void;
  /** Average tempo factor (0.5-1.5) of the last Play along run on a song at a level, or null. Start tempo of the next Follow run. */
  getPace(songId: string, l: Level): number | null;
  setPace(songId: string, l: Level, factor: number): void;
  /** One flag per phrase of the song (see splitPhrases). Shared across keys. */
  getPhraseProgress(songId: string): boolean[];
  /** A learned phrase stays learned. */
  markPhraseLearned(songId: string, i: number): void;
  /** Clean Practice loop passes in a row over phrase `i`. */
  getPhraseStreak(songId: string, i: number): number;
  setPhraseStreak(songId: string, i: number, n: number): void;
  /** Goal songs (up to 3, in pin order). Ids of songs that no longer exist are dropped. */
  getGoals(): string[];
  setGoals(ids: string[]): void;
  /** Goal milestones a song has reached. The set only grows (an edit or a pushed-out run never takes one back). */
  getMilestones(songId: string): string[];
  addMilestones(songId: string, ms: string[]): void;
  /** Keeps the highest mastery of a song per week (weekStartIso is a Monday). */
  recordWeekly(songId: string, weekStartIso: string, level: Level, mastery: number): void;
  /** Best mastery per week with the level it was reached at, oldest first. */
  getWeekly(songId: string): WeeklyEntry[];
  /** A copy of the progression slice. */
  getProgression(): Progression;
  /** `fn` mutates a copy; the result is cleaned and saved. */
  updateProgression(fn: (p: Progression) => void): void;
  /**
   * Adds the occurrences of one run to the skill evidence. Writes nothing when `progression` is off or
   * the instrument in use is not the soprano (the map follows soprano fingering).
   */
  recordSkillRun(song: Song, stats: NoteStat[], meta: RunMeta): void;
  /** 1 to MAX_PLAYERS players. `players[0].id` is 'me' and its instrument is `settings.instrument`. */
  getPlayers(): Player[];
  /** Keeps 'me' first, caps at MAX_PLAYERS, drops invalid entries. */
  setPlayers(players: Player[]): void;
  /** Together runs per song, level and player ('team' for Team). Never touches solo runs, mastery or weekly. */
  recordTogetherRun(songId: string, l: Level, playerId: string, run: Run): { rank: number | null };
  getTogetherRuns(songId: string, l: Level, playerId: string): Run[];
}
export type WeeklyEntry = { week: string; level: Level; mastery: number };
function isValidGoal(g: unknown): g is Goal {
  return isObj(g) && GOAL_MINUTES.includes(g.minutes as number) && isNum(g.days) && Number.isInteger(g.days) && g.days >= 1 && g.days <= 7;
}

export type Persona = 'path' | 'explorer' | 'free';
const PERSONAS: Persona[] = ['path', 'explorer', 'free'];
const isPersona = (v: unknown): v is Persona => typeof v === 'string' && (PERSONAS as string[]).includes(v);

/** Evidence of one skill: `recent` = last RECENT_N occurrences as '1' (hit) / '0', `days` = last DAYS_KEPT distinct ISO dates. */
/** `p1` (P1 only): the 3-star runs as {date, songId}; old blobs have none. */
export type Ev = { recent: string; n: number; days: string[]; masteredAt?: string; p1?: { date: string; songId: string }[] };
export type Credit = 'song' | 'backfill' | 'placement';
export type Progression = {
  evidence: Partial<Record<SkillId, Ev>>;
  credited: Partial<Record<SkillId, Credit>>;
  stamps: Record<number, string>;
  ignored: SkillId[];
  welcomed: boolean;
  backfilled: boolean;
  placed: boolean;
  /** Ear rung (0-based) the player stands on; resumes the next visit. */
  earRung: number;
};
const emptyProgression = (): Progression => ({ evidence: {}, credited: {}, stamps: {}, ignored: [], welcomed: false, backfilled: false, placed: false, earRung: 0 });
const isEv = (e: unknown): e is Ev =>
  isObj(e) && typeof e.recent === 'string' && /^[01]*$/.test(e.recent) && e.recent.length <= RECENT_N && isNum(e.n) && e.n >= 0 &&
  Array.isArray(e.days) && e.days.length <= DAYS_KEPT && e.days.every((d) => typeof d === 'string' && ISO_DATE.test(d)) &&
  (e.masteredAt === undefined || (typeof e.masteredAt === 'string' && ISO_DATE.test(e.masteredAt))) &&
  (e.p1 === undefined || (Array.isArray(e.p1) && e.p1.length <= 20 && e.p1.every((h) => isObj(h) && typeof h.songId === 'string' && typeof h.date === 'string' && ISO_DATE.test(h.date))));
/** A malformed slice loads as defaults; a malformed entry inside a good slice is dropped alone. */
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
function cleanProgression(v: unknown): Progression {
  const out = emptyProgression();
  if (!isObj(v)) return out;
  if (isObj(v.evidence)) for (const [k, e] of Object.entries(v.evidence)) if (!UNSAFE_KEYS.has(k) && isEv(e)) (out.evidence as Record<string, Ev>)[k] = { ...e, days: [...e.days], ...(e.p1 ? { p1: e.p1.map((h) => ({ ...h })) } : {}) };
  if (isObj(v.credited)) for (const [k, c] of Object.entries(v.credited)) if (c === 'song' || c === 'backfill' || c === 'placement') (out.credited as Record<string, Credit>)[k] = c;
  if (isObj(v.stamps)) for (const [k, d] of Object.entries(v.stamps)) if (/^\d+$/.test(k) && typeof d === 'string' && ISO_DATE.test(d)) out.stamps[Number(k)] = d;
  if (Array.isArray(v.ignored)) out.ignored = [...new Set(v.ignored.filter(isSkillId))];
  out.welcomed = v.welcomed === true;
  out.backfilled = v.backfilled === true;
  out.placed = v.placed === true;
  if (typeof v.earRung === 'number' && Number.isInteger(v.earRung) && v.earRung >= 0 && v.earRung <= ECHO_RUNG_COUNT - 1) out.earRung = v.earRung;
  return out;
}
const copyProgression = (p: Progression): Progression => ({
  evidence: Object.fromEntries(Object.entries(p.evidence).map(([k, e]) => [k, { ...e, days: [...e.days], ...(e.p1 ? { p1: e.p1.map((h) => ({ ...h })) } : {}) }])),
  credited: { ...p.credited }, stamps: { ...p.stamps }, ignored: [...p.ignored],
  welcomed: p.welcomed, backfilled: p.backfilled, placed: p.placed, earRung: p.earRung,
});

export type Settings = { staff: boolean; marchClick: boolean; latencyMs: number; goal: Goal; theme: string; instrument: InstrumentId;
  /** The piano's tuning in cents from concert pitch, or null before the four-key setup. */
  pianoCents: number | null; drumVolume: number; headphones: boolean; persona: Persona; features: Record<FeatureId, boolean> };

const KEY = 'flute-hero.v1';
const isResult = (r: unknown): boolean => {
  if (!r || typeof r !== 'object') return false;
  const o = r as Record<string, unknown>;
  return [o.stars, o.firstTry, o.total, o.streak].every((v) => typeof v === 'number' && Number.isFinite(v));
};
const isProgress = (p: unknown): p is ProgressEntry => {
  if (!p || typeof p !== 'object') return false;
  const o = p as Record<string, unknown>;
  return isResult(o.best) && isResult(o.last) && typeof o.plays === 'number' && Number.isFinite(o.plays);
};

type Data = {
  songs: Song[];
  progress: Record<string, ProgressEntry>;
  levels: Record<string, Level>;
  runs: Record<string, Run[]>;
  mastery: Record<string, number>;
  themes: { unlocked: string[]; active: string };
  goal: Goal;
  settings: { staff: boolean; marchClick: boolean; latencyMs: number; instrument: InstrumentId; pianoCents: number | null; drumVolume: number; headphones: boolean; persona: Persona; features: Record<FeatureId, boolean> };
  practiceSeconds: Record<string, number>;
  offers: Record<string, true>;
  lastThemeUnlockWeek: string | null;
  noteStats: Record<string, NoteStat[][]>;
  transposes: Record<string, number>;
  pace: Record<string, number>;
  phrases: Record<string, boolean[]>;
  phraseStreaks: Record<string, number>;
  goals: string[];
  goalMilestones: Record<string, string[]>;
  weekly: Record<string, WeeklyEntry[]>;
  progression: Progression;
  /** Guests and player 1's colour and initial. Player 1's instrument is settings.instrument. */
  players: Player[];
  togetherRuns: Record<string, Run[]>;
};

const MAX_PHRASES = 200;
export const MAX_GOALS = 3;
const MAX_WEEKS = 52;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const LEVEL_IDS = ['easy', 'medium', 'hard'];
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isRun = (r: unknown): r is Run => {
  if (!isObj(r)) return false;
  return [r.score, r.perfect, r.great, r.good, r.tempo].every(isNum) &&
    (r.stars === 1 || r.stars === 2 || r.stars === 3) && typeof r.date === 'string';
};
const isStat = (s: unknown): s is NoteStat =>
  isObj(s) && [s.midi, s.cents, s.wobble, s.beats].every(isNum) && (s.prevMidi === null || isNum(s.prevMidi)) &&
  (s.dtMs === null || isNum(s.dtMs)) && typeof s.clean === 'boolean' && (s.firstTry === undefined || typeof s.firstTry === 'boolean') &&
  (s.grade === null || s.grade === 'perfect' || s.grade === 'great' || s.grade === 'good' || s.grade === 'close');
const isInstrumentId = (v: unknown): v is InstrumentId => typeof v === 'string' && Object.hasOwn(INSTRUMENTS, v);
/** Start value of the drumVolume setting: 60 % of the cap. */
export const DRUM_VOLUME_DEFAULT = DRUM_VOLUME_CAP * 0.6;
const clampDrumVolume = (v: number): number => Math.max(0, Math.min(DRUM_VOLUME_CAP, v));
const clampLatency = (v: number): number => Math.max(-LATENCY_LIMIT, Math.min(LATENCY_LIMIT, v));

const isWeekly = (w: unknown): w is WeeklyEntry =>
  isObj(w) && typeof w.week === 'string' && ISO_DATE.test(w.week) && typeof w.level === 'string' && LEVEL_IDS.includes(w.level) && isNum(w.mastery) && w.mastery >= 0;
/** Strings in `known`, once each, at most MAX_GOALS. */
function cleanGoals(ids: unknown[], known: Set<string>): string[] {
  const out: string[] = [];
  for (const id of ids) if (typeof id === 'string' && known.has(id) && !out.includes(id)) out.push(id);
  return out.slice(0, MAX_GOALS);
}

/** Copy only known ids with boolean values; anything else keeps its default. */
function mergeFeatures(into: Record<FeatureId, boolean>, from: unknown): void {
  if (!isObj(from)) return;
  for (const id of FEATURE_IDS) if (typeof from[id] === 'boolean') into[id] = from[id] as boolean;
}

/** songId:level:playerId; a hand-edited blob cannot grow the slice without limit. */
const TOGETHER_KEY = /^[^:]+:(easy|medium|hard):[^:]+$/;
const MAX_TOGETHER_KEYS = 500;

const defaultMe = (): Player => ({ id: 'me', initial: 'A', hue: PLAYER_HUES[0]!, instrument: 'soprano' });
const isPlayer = (p: unknown): p is Player =>
  isObj(p) && typeof p.id === 'string' && p.id.length > 0 && p.id.length <= 16 && !UNSAFE_KEYS.has(p.id) &&
  p.id !== 'team' && !p.id.includes(':') &&
  typeof p.initial === 'string' && [...p.initial].length >= 1 && [...p.initial].length <= 2 &&
  isNum(p.hue) && p.hue >= 35 && p.hue <= 299 && isInstrumentId(p.instrument);
/** A malformed list loads as the default. Any bad entry spoils the whole list. 'me' is first and unique, ids are unique, at most MAX_PLAYERS. */
function cleanPlayers(v: unknown): Player[] {
  if (!Array.isArray(v) || !v.every(isPlayer)) return [defaultMe()];
  return normalisePlayers(v as Player[]);
}

/** 'me' first and unique, ids unique, at most MAX_PLAYERS. */
function normalisePlayers(list: Player[]): Player[] {
  const me = list.find((p) => p.id === 'me') ?? defaultMe();
  const seen = new Set<string>(['me']);
  const rest: Player[] = [];
  for (const p of list) if (!seen.has(p.id)) { seen.add(p.id); rest.push({ ...p }); }
  return [{ ...me }, ...rest].slice(0, MAX_PLAYERS);
}

function emptyData(): Data {
  return {
    songs: [], progress: {}, levels: {}, runs: {}, mastery: {},
    themes: { unlocked: ['default'], active: 'default' }, goal: { ...DEFAULT_GOAL },
    settings: { staff: true, marchClick: false, latencyMs: 0, instrument: 'soprano', pianoCents: null, drumVolume: DRUM_VOLUME_DEFAULT, headphones: false, persona: 'free', features: defaultFeatures() }, practiceSeconds: {}, offers: {}, lastThemeUnlockWeek: null, noteStats: {}, transposes: {}, pace: {}, phrases: {}, phraseStreaks: {}, goals: [], goalMilestones: {}, weekly: {}, progression: emptyProgression(),
    players: [defaultMe()], togetherRuns: {},
  };
}

function load(storage: Storage | null): Data {
  const out = emptyData();
  if (!storage) return out;
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return out;
    const d = JSON.parse(raw) as Record<string, unknown> | null;
    if (!isObj(d)) return out;
    if (isObj(d.progress)) {
      for (const [k, v] of Object.entries(d.progress)) if (isProgress(v)) out.progress[k] = v;
    }
    out.songs = Array.isArray(d.songs) ? d.songs.filter(isValidSong) : [];
    if (isObj(d.levels)) {
      for (const [k, v] of Object.entries(d.levels)) if (typeof v === 'string' && LEVEL_IDS.includes(v)) out.levels[k] = v as Level;
    }
    if (isObj(d.runs)) {
      for (const [k, v] of Object.entries(d.runs)) {
        if (Array.isArray(v)) out.runs[k] = v.filter(isRun).sort((a, b) => b.score - a.score).slice(0, TOP_N);
      }
    }
    if (isObj(d.mastery)) {
      for (const [k, v] of Object.entries(d.mastery)) if (isNum(v) && v >= 0) out.mastery[k] = v;
    }
    if (isObj(d.themes)) {
      const u = Array.isArray(d.themes.unlocked)
        ? d.themes.unlocked.filter((t): t is string => typeof t === 'string' && THEMES.includes(t))
        : [];
      out.themes.unlocked = [...new Set(['default', ...u])];
      if (typeof d.themes.active === 'string' && out.themes.unlocked.includes(d.themes.active)) out.themes.active = d.themes.active;
    }
    if (isValidGoal(d.goal)) {
      out.goal = { minutes: d.goal.minutes, days: d.goal.days };
    }
    if (isObj(d.settings)) {
      if (typeof d.settings.staff === 'boolean') out.settings.staff = d.settings.staff;
      if (typeof d.settings.marchClick === 'boolean') out.settings.marchClick = d.settings.marchClick;
      if (isNum(d.settings.latencyMs)) out.settings.latencyMs = clampLatency(d.settings.latencyMs);
      if (isInstrumentId(d.settings.instrument)) out.settings.instrument = d.settings.instrument;
      if (isNum(d.settings.pianoCents) && Math.abs(d.settings.pianoCents) <= MAX_PIANO_CENTS) out.settings.pianoCents = d.settings.pianoCents;
      if (isNum(d.settings.drumVolume)) out.settings.drumVolume = clampDrumVolume(d.settings.drumVolume);
      if (typeof d.settings.headphones === 'boolean') out.settings.headphones = d.settings.headphones;
      if (isPersona(d.settings.persona)) out.settings.persona = d.settings.persona;
      mergeFeatures(out.settings.features, d.settings.features);
    }
    if (isObj(d.practiceSeconds)) {
      for (const [k, v] of Object.entries(d.practiceSeconds)) if (isNum(v) && v >= 0) out.practiceSeconds[k] = v;
    }
    if (isObj(d.offers)) {
      for (const [k, v] of Object.entries(d.offers)) if (v === true) out.offers[k] = true;
    }
    if (typeof d.lastThemeUnlockWeek === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.lastThemeUnlockWeek)) {
      out.lastThemeUnlockWeek = d.lastThemeUnlockWeek;
    }
    if (isObj(d.noteStats)) {
      for (const [k, v] of Object.entries(d.noteStats)) {
        if (Array.isArray(v)) out.noteStats[k] = v.filter((r): r is NoteStat[] => Array.isArray(r) && r.every(isStat)).slice(-MAX_RUNS).map((r) => r.map((x) => ({ ...x, firstTry: x.firstTry !== false })));
      }
    }
    if (isObj(d.transposes)) {
      for (const [k, v] of Object.entries(d.transposes)) if (isNum(v) && Number.isInteger(v) && v !== 0 && Math.abs(v) <= MAX_TRANSPOSE) out.transposes[k] = v;
    }
    if (isObj(d.pace)) {
      for (const [k, v] of Object.entries(d.pace)) if (isNum(v) && v >= 0.5 && v <= 1.5) out.pace[k] = v;
    }
    if (isObj(d.phrases)) {
      for (const [k, v] of Object.entries(d.phrases)) {
        if (Array.isArray(v) && v.length <= MAX_PHRASES) out.phrases[k] = v.map((x) => x === true);
      }
    }
    if (isObj(d.phraseStreaks)) {
      for (const [k, v] of Object.entries(d.phraseStreaks)) if (isNum(v) && Number.isInteger(v) && v > 0) out.phraseStreaks[k] = Math.min(v, 2);
    }
    if (Array.isArray(d.goals)) {
      const known = new Set([...LIBRARY.map((x) => x.id), ...out.songs.map((x) => x.id)]);
      out.goals = cleanGoals(d.goals, known);
    }
    if (isObj(d.goalMilestones)) {
      for (const [k, v] of Object.entries(d.goalMilestones)) {
        if (Array.isArray(v)) out.goalMilestones[k] = MILESTONES.filter((m) => v.includes(m));
      }
    }
    if (isObj(d.weekly)) {
      for (const [k, v] of Object.entries(d.weekly)) {
        if (Array.isArray(v)) out.weekly[k] = v.filter(isWeekly).sort((a, b) => (a.week < b.week ? -1 : 1)).slice(-MAX_WEEKS).map((w) => ({ week: w.week, level: w.level, mastery: w.mastery }));
      }
    }
    out.progression = cleanProgression(d.progression);
    out.players = cleanPlayers(d.players);
    if (isObj(d.togetherRuns)) {
      for (const [k, v] of Object.entries(d.togetherRuns)) {
        if (Object.keys(out.togetherRuns).length >= MAX_TOGETHER_KEYS) break;
        if (!UNSAFE_KEYS.has(k) && TOGETHER_KEY.test(k) && Array.isArray(v)) out.togetherRuns[k] = v.filter(isRun).sort((a, b) => b.score - a.score).slice(0, TOP_N);
      }
    }
    return out;
  } catch {
    return emptyData();
  }
}

export function createStore(storage: Storage | null): Store {
  const data = load(storage);
  const store: Store = {
    persistent: storage !== null,
    listSongs: () => [...LIBRARY, ...[...data.songs].sort((a, b) => b.createdAt - a.createdAt)],
    saveSong(s) {
      if (!isValidSong(s)) return false;
      data.songs = [...data.songs.filter((x) => x.id !== s.id), s];
      flush();
      return true;
    },
    deleteSong(id) {
      data.songs = data.songs.filter((x) => x.id !== id);
      delete data.transposes[id];
      for (const k of Object.keys(data.pace)) if (k.startsWith(`${id}:`)) delete data.pace[k];
      data.goals = data.goals.filter((g) => g !== id);
      delete data.goalMilestones[id];
      delete data.phrases[id];
      delete data.weekly[id];
      for (const k of Object.keys(data.phraseStreaks)) if (k.startsWith(`${id}:`)) delete data.phraseStreaks[k];
      flush();
    },
    getProgress: (songId, mode) => data.progress[`${songId}:${mode}`],
    recordResult(songId, mode, r) {
      const k = `${songId}:${mode}`;
      const old = data.progress[k];
      const improvedBy = old ? Math.max(0, r.firstTry - old.last.firstTry) : 0;
      data.progress[k] = {
        best: old && old.best.firstTry >= r.firstTry ? old.best : r,
        last: r,
        plays: (old?.plays ?? 0) + 1,
      };
      flush();
      return { improvedBy };
    },
    getLevel: (songId) => data.levels[songId] ?? 'easy',
    setLevel(songId, l) {
      data.levels[songId] = l;
      flush();
    },
    getRuns: (songId, l) => [...(data.runs[`${songId}:${l}`] ?? [])],
    getMastery: (songId, l) => data.mastery[`${songId}:${l}`] ?? 0,
    recordRun(songId, l, run, mastery, levelTempo) {
      if (!counts(levelTempo, run.tempo)) return { rank: null, masteryRose: 0 };
      const k = `${songId}:${l}`;
      const { top, rank } = insertRun(data.runs[k] ?? [], run);
      const prev = data.mastery[k] ?? 0;
      const next = nextMastery(prev, mastery);
      data.runs[k] = top;
      data.mastery[k] = next;
      if (ISO_DATE.test(run.date)) store.recordWeekly(songId, weekStart(run.date), l, mastery);
      flush();
      return { rank, masteryRose: next - prev };
    },
    addPracticeSeconds(isoDate, s) {
      if (!isNum(s) || s <= 0) return;
      data.practiceSeconds[isoDate] = (data.practiceSeconds[isoDate] ?? 0) + s;
      flush();
    },
    getPracticeSeconds: () => ({ ...data.practiceSeconds }),
    getSettings: () => ({ ...data.settings, features: { ...data.settings.features }, goal: { ...data.goal }, theme: data.themes.active }),
    setSettings(p) {
      if (p.staff !== undefined) data.settings.staff = p.staff;
      if (typeof p.marchClick === 'boolean') data.settings.marchClick = p.marchClick;
      if (p.latencyMs !== undefined && isNum(p.latencyMs)) data.settings.latencyMs = clampLatency(p.latencyMs);
      if (isInstrumentId(p.instrument)) data.settings.instrument = p.instrument;
      if (isNum(p.pianoCents) && Math.abs(p.pianoCents) <= MAX_PIANO_CENTS) data.settings.pianoCents = p.pianoCents;
      if (p.drumVolume !== undefined && isNum(p.drumVolume)) data.settings.drumVolume = clampDrumVolume(p.drumVolume);
      if (typeof p.headphones === 'boolean') data.settings.headphones = p.headphones;
      if (isPersona(p.persona)) data.settings.persona = p.persona;
      if (p.features) mergeFeatures(data.settings.features, p.features);
      if (p.goal && isValidGoal(p.goal)) data.goal = { ...p.goal };
      if (p.theme !== undefined && data.themes.unlocked.includes(p.theme)) data.themes.active = p.theme;
      flush();
    },
    getThemes: () => [...data.themes.unlocked],
    unlockTheme(t) {
      if (!THEMES.includes(t) || data.themes.unlocked.includes(t)) return;
      data.themes.unlocked = [...data.themes.unlocked, t];
      flush();
    },
    offerShown: (songId, l) => data.offers[`${songId}:${l}`] === true,
    markOffer(songId, l) {
      data.offers[`${songId}:${l}`] = true;
      flush();
    },
    getLastThemeUnlockWeek: () => data.lastThemeUnlockWeek,
    setLastThemeUnlockWeek(w) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(w)) return;
      data.lastThemeUnlockWeek = w;
      flush();
    },
    addRunStats(songId, stats) {
      if (!Array.isArray(stats) || !stats.every(isStat)) return;
      data.noteStats[songId] = [...(data.noteStats[songId] ?? []), stats.map((x) => ({ ...x }))].slice(-MAX_RUNS);
      flush();
    },
    getRunStats: (songId) => (data.noteStats[songId] ?? []).map((r) => r.map((x) => ({ ...x }))),
    getTranspose: (songId) => data.transposes[songId] ?? 0,
    setTranspose(songId, k) {
      if (!isNum(k) || !Number.isInteger(k)) return;
      const v = Math.max(-MAX_TRANSPOSE, Math.min(MAX_TRANSPOSE, k));
      if (v === 0) delete data.transposes[songId];
      else data.transposes[songId] = v;
      flush();
    },
    getPace: (songId, l) => data.pace[`${songId}:${l}`] ?? null,
    setPace(songId, l, factor) {
      if (!isNum(factor) || factor < 0.5 || factor > 1.5) return;
      data.pace[`${songId}:${l}`] = factor;
      flush();
    },
    getPhraseProgress: (songId) => [...(data.phrases[songId] ?? [])],
    markPhraseLearned(songId, i) {
      if (!Number.isInteger(i) || i < 0 || i >= MAX_PHRASES) return;
      const a = [...(data.phrases[songId] ?? [])];
      while (a.length <= i) a.push(false);
      a[i] = true;
      data.phrases[songId] = a;
      flush();
    },
    getPhraseStreak: (songId, i) => data.phraseStreaks[`${songId}:${i}`] ?? 0,
    setPhraseStreak(songId, i, n) {
      if (!isNum(n) || !Number.isInteger(i) || i < 0) return;
      const k = `${songId}:${i}`;
      if (n <= 0) delete data.phraseStreaks[k];
      else data.phraseStreaks[k] = Math.min(Math.floor(n), 2);
      flush();
    },
    getGoals: () => [...data.goals],
    setGoals(ids) {
      data.goals = cleanGoals(ids, new Set(store.listSongs().map((x) => x.id)));
      flush();
    },
    getMilestones: (songId) => [...(data.goalMilestones[songId] ?? [])],
    addMilestones(songId, ms) {
      const have = data.goalMilestones[songId] ?? [];
      const next = MILESTONES.filter((m) => have.includes(m) || ms.includes(m));
      if (next.length === have.length) return;
      data.goalMilestones[songId] = [...next];
      flush();
    },
    recordWeekly(songId, weekStartIso, level, mastery) {
      if (!ISO_DATE.test(weekStartIso) || !isNum(mastery) || mastery < 0 || !LEVEL_IDS.includes(level)) return;
      const list = [...(data.weekly[songId] ?? [])];
      const at = list.findIndex((w) => w.week === weekStartIso);
      if (at >= 0) {
        if (mastery <= list[at]!.mastery) return;
        list[at] = { week: weekStartIso, level, mastery };
      } else {
        list.push({ week: weekStartIso, level, mastery });
        list.sort((a, b) => (a.week < b.week ? -1 : 1));
      }
      data.weekly[songId] = list.slice(-MAX_WEEKS);
      flush();
    },
    getWeekly: (songId) => (data.weekly[songId] ?? []).map((w) => ({ ...w })),
    getProgression: () => copyProgression(data.progression),
    updateProgression(fn) {
      const next = copyProgression(data.progression);
      fn(next);
      data.progression = cleanProgression(next);
      flush();
    },
    getPlayers() {
      const { instrument, features } = data.settings;
      const soprano = !features.instruments;
      return data.players.map((p, i) => ({ ...p, instrument: soprano ? 'soprano' : i === 0 ? instrument : p.instrument }));
    },
    setPlayers(players) {
      // An edit drops only its invalid entries (load stays all-or-nothing). With instruments off,
      // getPlayers reports soprano for everyone, so a stored guest keeps its own instrument.
      const prev = new Map(data.players.map((p) => [p.id, p]));
      const keep = !data.settings.features.instruments;
      const valid = (Array.isArray(players) ? players : []).filter(isPlayer)
        .map((p) => (keep && prev.has(p.id) ? { ...p, instrument: prev.get(p.id)!.instrument } : p));
      data.players = normalisePlayers(valid);
      flush();
    },
    recordTogetherRun(songId, l, playerId, run) {
      const k = `${songId}:${l}:${playerId}`;
      const { top, rank } = insertRun(data.togetherRuns[k] ?? [], run);
      data.togetherRuns[k] = top;
      flush();
      return { rank };
    },
    getTogetherRuns: (songId, l, playerId) => [...(data.togetherRuns[`${songId}:${l}:${playerId}`] ?? [])],
    recordSkillRun(song, stats, meta) {
      const { features, instrument } = data.settings;
      if (!features.progression || (features.instruments && instrument !== 'soprano')) return;
      const byId = new Map<SkillId, boolean[]>();
      for (const o of occurrences(song, stats, meta)) byId.set(o.id, [...(byId.get(o.id) ?? []), o.hit]);
      store.updateProgression((p) => {
        for (const [id, hits] of byId) p.evidence[id] = addOccurrences(p.evidence[id], hits, meta.date, id, song.id);
        // Song credit and stamps: a worse later run clears nothing (credit and stamps only grow).
        creditRun(p, song, meta);
        stampDone(p, meta.date);
      });
    },
  };
  function flush(): void {
    if (!storage) return;
    try {
      storage.setItem(KEY, JSON.stringify(data));
    } catch {
      store.persistent = false;
    }
  }
  return store;
}
