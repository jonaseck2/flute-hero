export type Level = 'easy' | 'medium' | 'hard';
export type LevelSpec = { tempo: number; perfectMs: number; legend: boolean; staff: 'dim' | 'equal' | 'lead' };

export const LEVELS: Record<Level, LevelSpec> = {
  easy: { tempo: 0.7, perfectMs: 150, legend: true, staff: 'dim' },
  medium: { tempo: 0.85, perfectMs: 100, legend: false, staff: 'equal' },
  hard: { tempo: 1, perfectMs: 60, legend: false, staff: 'lead' },
};
export const LEVEL_ORDER: Level[] = ['easy', 'medium', 'hard'];
