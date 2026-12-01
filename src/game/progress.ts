export type Run = {
  score: number;
  stars: 1 | 2 | 3;
  date: string;
  perfect: number;
  great: number;
  good: number;
  tempo: number;
};

export const TOP_N = 5;
export const THEMES = ['default', 'skog', 'solnedgang', 'hav'];
export const LATENCY_LIMIT = 150;

/** Keeps the top 5 by score (a tie ranks below the older run). Rank is 1-based, null if not in the top 5. */
export function insertRun(top: Run[], run: Run): { top: Run[]; rank: number | null } {
  let at = top.findIndex((r) => run.score > r.score);
  if (at < 0) at = top.length;
  const next = [...top.slice(0, at), run, ...top.slice(at)].slice(0, TOP_N);
  return { top: next, rank: at < TOP_N ? at + 1 : null };
}

export function counts(levelTempo: number, runTempo: number): boolean {
  return runTempo >= levelTempo - 1e-9;
}

export function nextMastery(prev: number, run: number): number {
  return Math.max(prev, run);
}

export type Goal = { minutes: 5 | 10 | 15 | 20; days: number };
export const DEFAULT_GOAL: Goal = { minutes: 10, days: 5 };
export const GOAL_MINUTES = [5, 10, 15, 20];

const DAY_MS = 86_400_000;
const parse = (iso: string): number => Date.parse(`${iso}T00:00:00Z`);
const fmt = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** The Monday on or before an ISO date (YYYY-MM-DD). */
export function weekStart(isoDate: string): string {
  const ms = parse(isoDate);
  const dow = (new Date(ms).getUTCDay() + 6) % 7; // Monday = 0
  return fmt(ms - dow * DAY_MS);
}

export function weekProgress(
  secondsByDate: Record<string, number>,
  goal: Goal,
  today: string,
): { daysDone: number; complete: boolean } {
  const start = parse(weekStart(today));
  let daysDone = 0;
  for (let i = 0; i < 7; i++) {
    if ((secondsByDate[fmt(start + i * DAY_MS)] ?? 0) >= goal.minutes * 60) daysDone++;
  }
  return { daysDone, complete: daysDone >= goal.days };
}

/** 1 in 4 chance of a locked theme, at most one per week. */
export function drawTheme(
  unlocked: string[],
  all: string[],
  rand: () => number,
  unlockedThisWeek: boolean,
): string | null {
  if (unlockedThisWeek) return null;
  const locked = all.filter((t) => !unlocked.includes(t));
  if (locked.length === 0) return null;
  if (rand() >= 0.25) return null;
  return locked[Math.min(locked.length - 1, Math.floor(rand() * locked.length))] ?? null;
}

/** Moves halfway toward the median signed dt, clamped to ±150 ms. */
export function nextLatency(prevMs: number, dtsMs: number[]): number {
  if (dtsMs.length === 0) return prevMs;
  const s = [...dtsMs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  const m = s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
  const next = prevMs + (m - prevMs) / 2;
  return Math.max(-LATENCY_LIMIT, Math.min(LATENCY_LIMIT, next));
}

/** The latency setting after a run. A run with a drum mask leaves it unchanged: masked onsets are reported late, so their dts are biased. */
export function latencyAfterRun(prevMs: number, dtsMs: number[], masked: boolean): number {
  return masked ? prevMs : nextLatency(prevMs, dtsMs);
}
