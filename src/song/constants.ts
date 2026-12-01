import type { Song, TimeSig } from './types';

/** Lead-in before the first note, in beats. Play, concert recording and concert playback share it. */
export const LEAD_BEATS = 4;
/** Largest key shift, in semitones, in either direction. */
export const MAX_TRANSPOSE = 12;
/** The time signatures the game supports. */
export const SIGS: TimeSig[] = [[2, 4], [3, 4], [4, 4], [6, 8]];
/** Tempo range in bpm, for the editor and the importer. */
export const BPM_MIN = 20;
export const BPM_MAX = 300;

/** Bar length in quarter-note beats. */
export const barLength = (timeSig: Song['timeSig']): number => timeSig[0] * (timeSig[1] === 8 ? 0.5 : 1);
