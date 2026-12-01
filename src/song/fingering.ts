import type { Instrument } from './instruments';

/** 0 = open, 1 = closed, 0.5 = half (thumb pinched, or one hole of a double pair closed). */
export type Hole = 0 | 1 | 0.5;

/**
 * Baroque soprano-recorder fingering. `holes` are front holes 1..7 from the top.
 * Holes 6 and 7 are double holes: 0.5 closes the larger hole of the pair only.
 * `bellClosed` means the foot is closed against the knee (C♯6 only).
 */
export type Fingering = {
  thumb: Hole;
  holes: [Hole, Hole, Hole, Hole, Hole, Hole, Hole];
  bellClosed?: true;
};

const h = 0.5 as const;
const f = (thumb: Hole, holes: Fingering['holes'], bellClosed?: true): Fingering =>
  bellClosed ? { thumb, holes, bellClosed } : { thumb, holes };

/**
 * Written MIDI pitch (C4 = 60, all holes closed) to baroque fingering, 60..86.
 * Source: Dolmetsch baroque text chart (www.dolmetsch.com/textfingeringchart.htm).
 * F♯4 and G♯4 checked against the class teacher's drawings: both agree.
 * G♯4 uses hole 6 fully closed as the teacher draws it; Dolmetsch lists a half 6.
 */
export const BAROQUE: Record<number, Fingering> = {
  60: f(1, [1, 1, 1, 1, 1, 1, 1]), // C4
  61: f(1, [1, 1, 1, 1, 1, 1, h]), // C♯4
  62: f(1, [1, 1, 1, 1, 1, 1, 0]), // D4
  63: f(1, [1, 1, 1, 1, 1, h, 0]), // D♯4
  64: f(1, [1, 1, 1, 1, 1, 0, 0]), // E4
  65: f(1, [1, 1, 1, 1, 0, 1, 1]), // F4
  66: f(1, [1, 1, 1, 0, 1, 1, 0]), // F♯4
  67: f(1, [1, 1, 1, 0, 0, 0, 0]), // G4
  68: f(1, [1, 1, 0, 1, 1, 1, 0]), // G♯4
  69: f(1, [1, 1, 0, 0, 0, 0, 0]), // A4
  70: f(1, [1, 0, 1, 1, 0, 0, 0]), // A♯4
  71: f(1, [1, 0, 0, 0, 0, 0, 0]), // B4
  72: f(1, [0, 1, 0, 0, 0, 0, 0]), // C5
  73: f(0, [1, 1, 0, 0, 0, 0, 0]), // C♯5
  74: f(0, [0, 1, 0, 0, 0, 0, 0]), // D5
  75: f(0, [0, 1, 1, 1, 1, 1, 0]), // D♯5
  76: f(h, [1, 1, 1, 1, 1, 0, 0]), // E5
  77: f(h, [1, 1, 1, 1, 0, 1, 0]), // F5
  78: f(h, [1, 1, 1, 0, 1, 0, 0]), // F♯5
  79: f(h, [1, 1, 1, 0, 0, 0, 0]), // G5
  80: f(h, [1, 1, 0, 1, 0, 0, 0]), // G♯5
  81: f(h, [1, 1, 0, 0, 0, 0, 0]), // A5
  82: f(h, [1, 1, 0, 0, 1, 1, 0]), // A♯5
  83: f(h, [1, 1, 0, 1, 1, 0, 0]), // B5
  84: f(h, [1, 0, 0, 1, 1, 0, 0]), // C6
  85: f(h, [1, 0, 1, 1, 0, 1, 0], true), // C♯6 (bell closed)
  86: f(h, [1, 0, 1, 1, 0, 1, 0]), // D6
};

/**
 * Alto (F) recorder, written MIDI 65..91, read at sounding pitch with F fingering.
 * Each entry is the soprano shape for the note a fourth lower: ALTO[m] = BAROQUE[m - 5].
 * Source: Dolmetsch "F recorders" baroque column (www.dolmetsch.com/textfingeringchart.htm).
 * C♯5 (73) keeps the teacher's full hole 6, as soprano G♯4 does. Dolmetsch lists a half hole 6.
 */
export const ALTO: Record<number, Fingering> = {
  65: f(1, [1, 1, 1, 1, 1, 1, 1]), // F4
  66: f(1, [1, 1, 1, 1, 1, 1, h]), // F♯4
  67: f(1, [1, 1, 1, 1, 1, 1, 0]), // G4
  68: f(1, [1, 1, 1, 1, 1, h, 0]), // G♯4
  69: f(1, [1, 1, 1, 1, 1, 0, 0]), // A4
  70: f(1, [1, 1, 1, 1, 0, 1, 1]), // B♭4
  71: f(1, [1, 1, 1, 0, 1, 1, 0]), // B4
  72: f(1, [1, 1, 1, 0, 0, 0, 0]), // C5
  73: f(1, [1, 1, 0, 1, 1, 1, 0]), // C♯5 (full 6, deviation from Dolmetsch)
  74: f(1, [1, 1, 0, 0, 0, 0, 0]), // D5
  75: f(1, [1, 0, 1, 1, 0, 0, 0]), // E♭5
  76: f(1, [1, 0, 0, 0, 0, 0, 0]), // E5
  77: f(1, [0, 1, 0, 0, 0, 0, 0]), // F5
  78: f(0, [1, 1, 0, 0, 0, 0, 0]), // F♯5
  79: f(0, [0, 1, 0, 0, 0, 0, 0]), // G5
  80: f(0, [0, 1, 1, 1, 1, 1, 0]), // G♯5
  81: f(h, [1, 1, 1, 1, 1, 0, 0]), // A5
  82: f(h, [1, 1, 1, 1, 0, 1, 0]), // B♭5
  83: f(h, [1, 1, 1, 0, 1, 0, 0]), // B5
  84: f(h, [1, 1, 1, 0, 0, 0, 0]), // C6
  85: f(h, [1, 1, 0, 1, 0, 0, 0]), // C♯6
  86: f(h, [1, 1, 0, 0, 0, 0, 0]), // D6
  87: f(h, [1, 1, 0, 0, 1, 1, 0]), // E♭6
  88: f(h, [1, 1, 0, 1, 1, 0, 0]), // E6
  89: f(h, [1, 0, 0, 1, 1, 0, 0]), // F6
  90: f(h, [1, 0, 1, 1, 0, 1, 0], true), // F♯6 (bell closed)
  91: f(h, [1, 0, 1, 1, 0, 1, 0]), // G6
};

/**
 * Soprano is the default. Type-only import of Instrument keeps instruments.ts and this file
 * free of a runtime import cycle (instruments.ts holds the tables).
 */
export function fingeringFor(midi: number, inst?: Instrument): Fingering | null {
  return (inst ? inst.fingering : BAROQUE)[midi] ?? null;
}
