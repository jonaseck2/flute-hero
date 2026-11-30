import type { Result } from '../song/types';

export function stars(firstTry: number, total: number): 1 | 2 | 3 {
  if (total <= 0) return 1;
  const r = firstTry / total;
  if (r >= 0.9) return 3;
  if (r >= 0.7) return 2;
  return 1;
}

export type Judgement = {
  kind: 'hit' | 'wrong' | 'close';
  index: number;
  expected: number;
  played: number;
  firstTry: boolean;
};

/** Tracks per-note outcomes and builds the Result. */
export class Tally {
  private outcomes: boolean[] = [];
  constructor(private total: number) {}
  record(firstTry: boolean): void {
    this.outcomes.push(firstTry);
  }
  result(): Result {
    let firstTry = 0;
    let run = 0;
    let streak = 0;
    for (const o of this.outcomes) {
      if (o) {
        firstTry++;
        run++;
        if (run > streak) streak = run;
      } else run = 0;
    }
    return { stars: stars(firstTry, this.total), firstTry, total: this.total, streak };
  }
}
