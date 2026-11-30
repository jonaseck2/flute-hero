import { SILENCE_DB } from '../audio/pitch';
import type { ToneFrame } from '../audio/tracker';
import { ATTACK_MS, END_TRIM_MS, MIN_SQUEAK_FRAMES, MIN_TIP_SHARE, TONE } from './toneConfig';

export type ToneSample = { midi: number; cents: number; wobble: number; clarity: number; attack: number; squeak: boolean; empty?: boolean };
export type ToneTip = 'lessAir' | 'moreAir' | 'steady' | 'cover' | 'softStart' | 'softer';

const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / (xs.length || 1);

/**
 * Tone of one held note from its frames (NoteTracker.heldFrames / endedFrames). The held pitch is the
 * most frequent MIDI. Attack: mean clarity over the first ATTACK_MS from the first frame above the
 * silence gate, where a frame not at the held pitch counts 0 (a hissy start gives YIN no pitch).
 * Cents, wobble and clarity: frames at the held pitch after the attack, without the last END_TRIM_MS
 * (the 2048-sample window there already overlaps the gap or the next note). Squeak: at least
 * MIN_SQUEAK_FRAMES frames one octave up (one YIN octave error is not a squeak). No frames: a neutral
 * sample flagged `empty`, which isClean accepts and toneTip does not count.
 */
export function toneOf(frames: ToneFrame[]): ToneSample {
  if (frames.length === 0) return { midi: 0, cents: 0, wobble: 0, clarity: 1, attack: 1, squeak: false, empty: true };
  const count = new Map<number, number>();
  for (const f of frames) if (f.midi !== null) count.set(f.midi, (count.get(f.midi) ?? 0) + 1);
  let midi = 0;
  let best = 0;
  for (const [m, n] of [...count].sort((a, b) => a[0] - b[0])) if (n > best) [midi, best] = [m, n];
  const at = frames.filter((f) => f.midi === midi);
  const first = at[0]?.t ?? 0;
  const last = at[at.length - 1]?.t ?? 0;
  const tA = frames.find((f) => f.db >= SILENCE_DB)?.t ?? first;
  const head = frames.filter((f) => f.t >= tA - 1e-9 && f.t < tA + ATTACK_MS / 1000 - 1e-9);
  const trimmed = at.filter((f) => f.t >= first + ATTACK_MS / 1000 - 1e-9 && f.t <= last - END_TRIM_MS / 1000 + 1e-9);
  const body = trimmed.length > 0 ? trimmed : at;
  const cents = mean(body.map((f) => f.cents));
  const wobble = Math.sqrt(mean(body.map((f) => (f.cents - cents) ** 2)));
  return {
    midi,
    cents,
    wobble,
    clarity: mean(body.map((f) => f.clarity)),
    attack: mean(head.map((f) => (f.midi === midi ? f.clarity : 0))),
    squeak: frames.filter((f) => f.midi === midi + 12).length >= MIN_SQUEAK_FRAMES,
  };
}

/** The problems of one note, in tip priority order. */
function problems(s: ToneSample): ToneTip[] {
  const out: ToneTip[] = [];
  if (s.squeak) out.push('softer');
  if (s.cents > TONE.cents) out.push('lessAir');
  if (s.cents < -TONE.cents) out.push('moreAir');
  if (s.wobble > TONE.wobble) out.push('steady');
  if (s.clarity < TONE.clarity) out.push('cover');
  if (s.attack < TONE.attack) out.push('softStart');
  return out;
}

export function isClean(s: ToneSample): boolean {
  return problems(s).length === 0;
}

const ORDER: ToneTip[] = ['softer', 'lessAir', 'moreAir', 'steady', 'cover', 'softStart'];

/**
 * The most frequent problem over the notes; ties go to the earlier entry of ORDER. null when all clean
 * or when the most frequent problem affects fewer than MIN_TIP_SHARE of the notes. Empty samples do not count.
 */
export function toneTip(samples: ToneSample[]): ToneTip | null {
  const real = samples.filter((s) => !s.empty);
  const n = new Map<ToneTip, number>();
  for (const s of real) for (const p of problems(s)) n.set(p, (n.get(p) ?? 0) + 1);
  let best: ToneTip | null = null;
  for (const t of ORDER) if ((n.get(t) ?? 0) > (best ? n.get(best)! : 0)) best = t;
  return best && n.get(best)! >= MIN_TIP_SHARE * real.length ? best : null;
}
