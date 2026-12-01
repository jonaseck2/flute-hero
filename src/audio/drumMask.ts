import { DRUM_MASK_MS } from './drumConfig';

const EPS = 1e-9;

/** Times of drum hits, in frame-clock seconds. A frame at `t` is masked within DRUM_MASK_MS after a hit. */
export class DrumMask {
  private hits: number[] = [];

  add(t: number): void {
    this.hits.push(t);
  }

  /** True when some hit h satisfies h <= t <= h + DRUM_MASK_MS / 1000. */
  covers(t: number): boolean {
    const span = DRUM_MASK_MS / 1000;
    return this.hits.some((h) => h <= t + EPS && t <= h + span + EPS);
  }

  /** Drops hits whose window ended before `before`. */
  prune(before: number): void {
    const span = DRUM_MASK_MS / 1000;
    this.hits = this.hits.filter((h) => h + span >= before);
  }
}
