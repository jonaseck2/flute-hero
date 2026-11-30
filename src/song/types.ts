export type Note = { midi: number; beat: number; beats: number };
export type TimeSig = [2 | 3 | 4 | 6, 4 | 8];
/** keySig counts sharps when positive and flats when negative. */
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
  createdAt: number;
};
export type Mode = 'practice' | 'playalong';
export type Result = { stars: 1 | 2 | 3; firstTry: number; total: number; streak: number };
