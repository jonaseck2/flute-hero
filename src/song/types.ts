/** `slur`: the note is slurred into from the previous one (no tongue). Notation marks it with a ~ prefix. */
export type Note = { midi: number; beat: number; beats: number; slur?: boolean };
export type TimeSig = [2 | 3 | 4 | 6, 4 | 8];
/** keySig counts sharps when positive and flats when negative. */
export type SongOrigin = 'mic' | 'editor' | 'midi' | 'musicxml' | 'scan';
export const SONG_ORIGINS: SongOrigin[] = ['mic', 'editor', 'midi', 'musicxml', 'scan'];
export type Song = {
  id: string;
  title: string;
  bpm: number;
  notes: Note[];
  timeSig: TimeSig;
  pickupBeats: number;
  keySig: number;
  source: 'recorded' | 'library';
  libraryId?: string;
  /** How a recorded song was made. Missing on songs saved before 2026-12. */
  origin?: SongOrigin;
  /** Library tags, e.g. 'march'. Missing on recorded songs. */
  tags?: string[];
  createdAt: number;
};
export type Mode = 'practice' | 'playalong';
export type Result = { stars: 1 | 2 | 3; firstTry: number; total: number; streak: number };
