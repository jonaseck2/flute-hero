import type { Store } from './storage/store';
import { en } from './i18n/en';
import { INSTRUMENTS, SOPRANO, type Instrument } from './song/instruments';

export type FeatureId = 'staff' | 'legend' | 'tone' | 'drills' | 'weeklyGoal' | 'themes' | 'leaderboard' | 'instruments'
  | 'songEntry' | 'goals' | 'phrases' | 'transpose' | 'marchDrills' | 'concert' | 'fifeDrum'
  | 'progression' | 'easyVersion' | 'playTogether' | 'duetParts' | 'secondHarmony' | 'followTempo' | 'install' | 'tuner' | 'sheetScan';

/** parked: built but withdrawn. Always off, no settings row, whatever an old install stored. */
export const FEATURES: { id: FeatureId; label: string; help: string; default: boolean; parked?: true }[] = [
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
  // Parked 2026-12-01: folding dropped main notes and made The British Grenadiers unrecognisable.
  { id: 'easyVersion', ...en.features.easyVersion, default: false, parked: true },
  { id: 'playTogether', ...en.features.playTogether, default: true },
  // Off until the Duet spike and judge pass (play-together plan, Tasks 6 and 7).
  { id: 'duetParts', ...en.features.duetParts, default: true },
  { id: 'secondHarmony', ...en.features.secondHarmony, default: true },
  { id: 'followTempo', ...en.features.followTempo, default: true },
  { id: 'install', ...en.features.install, default: true },
  { id: 'tuner', ...en.features.tuner, default: true },
  { id: 'sheetScan', ...en.features.sheetScan, default: true },
];

const PARKED = new Set(FEATURES.filter((f) => f.parked).map((f) => f.id));

export const FEATURE_IDS: FeatureId[] = FEATURES.map((f) => f.id);

export const defaultFeatures = (): Record<FeatureId, boolean> =>
  Object.fromEntries(FEATURES.map((f) => [f.id, f.default])) as Record<FeatureId, boolean>;

/** A feature switched off must not render at all. */
export function isOn(store: Store, id: FeatureId): boolean {
  if (PARKED.has(id)) return false;
  return store.getSettings().features[id];
}

/** The recorder in use. Soprano when the feature is off, whatever is stored. */
export function currentInstrument(store: Store): Instrument {
  return isOn(store, 'instruments') ? INSTRUMENTS[store.getSettings().instrument] : SOPRANO;
}
