import type { Song, Result } from '../song/types';
import type { Judgement } from './score';

export type Grade = 'perfect' | 'great' | 'good' | 'close';

export const POINTS: Record<Grade, number> = { perfect: 100, great: 70, good: 40, close: 10 };
const WEIGHT: Record<Grade, number> = { perfect: 1, great: 0.85, good: 0.7, close: 0 };

/** Grade for a right-pitch onset by absolute timing error. null = more than 400 ms off. */
export function gradeTiming(absDtMs: number, perfectMs: number): Grade | null {
  if (absDtMs <= perfectMs) return 'perfect';
  if (absDtMs <= Math.min(2 * perfectMs, 200)) return 'great';
  if (absDtMs <= 250) return 'good';
  if (absDtMs <= 400) return 'close';
  return null;
}

/** Multiplier x1..x4: one step up per 8 Perfect/Great/Good in a row, one step down per miss, Close holds. */
export class Combo {
  private mult: 1 | 2 | 3 | 4 = 1;
  private top = 0;
  private run = 0;
  get multiplier(): 1 | 2 | 3 | 4 { return this.mult; }
  get best(): number { return this.top; }
  hit(g: Grade): void {
    if (g === 'close') return;
    this.run++;
    if (this.run > this.top) this.top = this.run;
    if (this.run % 8 === 0 && this.mult < 4) this.mult = (this.mult + 1) as 2 | 3 | 4;
  }
  miss(): void {
    this.run = 0;
    if (this.mult > 1) this.mult = (this.mult - 1) as 1 | 2 | 3;
  }
}

/** Share of notes judged, weighted Perfect 1, Great .85, Good .7, Close and miss 0. */
export function masteryOf(grades: (Grade | null)[]): number {
  if (grades.length === 0) return 0;
  return grades.reduce((s, g) => s + (g ? WEIGHT[g] : 0), 0) / grades.length;
}

/** The window of `bars` consecutive bars with the lowest weighted score; the whole song if shorter. */
export function hardestBars(song: Song, grades: (Grade | null)[], bars = 4): { fromBeat: number; toBeat: number } {
  const q = (song.timeSig[0] * 4) / song.timeSig[1];
  const pickup = song.pickupBeats;
  const barOf = (beat: number) => Math.max(0, Math.floor((beat - pickup) / q + 1e-9));
  const total = song.notes.reduce((m, n) => Math.max(m, barOf(n.beat) + 1), 0);
  if (total <= bars) return { fromBeat: 0, toBeat: Math.max(pickup + total * q, 0) };
  const sum = new Array<number>(total).fill(0);
  const cnt = new Array<number>(total).fill(0);
  song.notes.forEach((n, i) => {
    const b = barOf(n.beat);
    const g = grades[i];
    sum[b]! += g ? WEIGHT[g] : 0;
    cnt[b]!++;
  });
  let bestStart = 0;
  let bestScore = Infinity;
  for (let s = 0; s + bars <= total; s++) {
    let sc = 0;
    let n = 0;
    for (let b = s; b < s + bars; b++) {
      sc += sum[b]!;
      n += cnt[b]!;
    }
    const mean = n === 0 ? 1 : sc / n;
    if (mean < bestScore) {
      bestScore = mean;
      bestStart = s;
    }
  }
  return { fromBeat: pickup + bestStart * q, toBeat: pickup + (bestStart + bars) * q };
}

export type GradedJudgement = Judgement & { grade: Grade | null; points: number; multiplier: number };
export type PlayAlongOptions = {
  perfectMs: number;
  latencyMs: number;
  /** Pitch distance modulo 12: a player an octave off still hits. Team uses it. Default false. */
  octaveFold?: boolean;
};
export type RunSummary = Result & {
  score: number;
  bestCombo: number;
  grades: (Grade | null)[];
  mastery: number;
  dts: number[];
};
