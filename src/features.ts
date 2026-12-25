import type { Store } from './storage/store';
import { en } from './i18n/en';
import { INSTRUMENTS, SOPRANO, tunedPiano, type Instrument } from './song/instruments';

export type FeatureId = 'staff' | 'legend' | 'tone' | 'drills' | 'weeklyGoal' | 'themes' | 'leaderboard' | 'instruments'
  | 'songEntry' | 'goals' | 'phrases' | 'transpose' | 'marchDrills' | 'concert' | 'fifeDrum'
  | 'progression' | 'easyVersion' | 'playTogether' | 'duetParts' | 'secondHarmony' | 'followTempo' | 'install' | 'tuner' | 'sheetScan' | 'waitGrip' | 'piano';

export const FEATURES: { id: FeatureId; label: string; help: string; default: boolean }[] = [
  { id: 'staff', ...en.features.staff, default: true },
  { id: 'legend', ...en.features.legend, default: true },
  { id: 'tone', ...en.features.tone, default: true },
  { id: 'drills', ...en.features.drills, default: true },
  { id: 'weeklyGoal', ...en.features.weeklyGoal, default: true },
  { id: 'themes', ...en.features.themes, default: true },
  { id: 'leaderboard', ...en.features.leaderboard, default: true },
  { id: 'instruments', ...en.features.instruments, default: true },
  { id: 'songEntry', ...en.features.songEntry, default: true },
  { id: 'goals', ...en.features.goals, default: true },
  { id: 'phrases', ...en.features.phrases, default: true },
  { id: 'transpose', ...en.features.transpose, default: true },
  { id: 'marchDrills', ...en.features.marchDrills, default: true },
  { id: 'concert', ...en.features.concert, default: true },
  { id: 'fifeDrum', ...en.features.fifeDrum, default: false },
  { id: 'progression', ...en.features.progression, default: true },
  { id: 'easyVersion', ...en.features.easyVersion, default: true },
  { id: 'playTogether', ...en.features.playTogether, default: true },
  // Off until the Duet spike and judge pass (play-together plan, Tasks 6 and 7).
  { id: 'duetParts', ...en.features.duetParts, default: true },
  { id: 'secondHarmony', ...en.features.secondHarmony, default: true },
  { id: 'followTempo', ...en.features.followTempo, default: true },
  { id: 'install', ...en.features.install, default: true },
  { id: 'tuner', ...en.features.tuner, default: true },
  { id: 'sheetScan', ...en.features.sheetScan, default: true },
  { id: 'waitGrip', ...en.features.waitGrip, default: true },
  { id: 'piano', ...en.features.piano, default: true },
];

export const FEATURE_IDS: FeatureId[] = FEATURES.map((f) => f.id);

export const defaultFeatures = (): Record<FeatureId, boolean> =>
  Object.fromEntries(FEATURES.map((f) => [f.id, f.default])) as Record<FeatureId, boolean>;

/** Features about breath, finger holes or several recorders, or not tested with a piano. Off while the piano is chosen. */
export const RECORDER_ONLY: ReadonlySet<FeatureId> = new Set<FeatureId>(
  ['tone', 'tuner', 'progression', 'drills', 'playTogether', 'duetParts', 'secondHarmony', 'concert', 'fifeDrum']);

/** True when the piano is the chosen instrument and both switches allow it. */
export function pianoChosen(store: Store): boolean {
  const s = store.getSettings();
  return s.instrument === 'piano' && s.features.instruments && s.features.piano;
}

/** A feature switched off must not render at all. */
export function isOn(store: Store, id: FeatureId): boolean {
  return store.getSettings().features[id] && !(RECORDER_ONLY.has(id) && pianoChosen(store));
}

/** The instrument in use, the piano with its measured tuning. Soprano when the feature is off, whatever is stored. */
export function currentInstrument(store: Store): Instrument {
  const s = store.getSettings();
  if (s.instrument === 'piano') return pianoChosen(store) ? tunedPiano(s.pianoCents ?? 0) : SOPRANO;
  return s.features.instruments ? INSTRUMENTS[s.instrument] : SOPRANO;
}
