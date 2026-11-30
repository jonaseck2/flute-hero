import type { Store } from './storage/store';
import { en } from './i18n/en';

export type FeatureId = 'staff' | 'legend' | 'tone' | 'drills' | 'weeklyGoal' | 'themes' | 'leaderboard';

export const FEATURES: { id: FeatureId; label: string; help: string; default: boolean }[] = [
  { id: 'staff', ...en.features.staff, default: true },
  { id: 'legend', ...en.features.legend, default: true },
  { id: 'tone', ...en.features.tone, default: true },
  { id: 'drills', ...en.features.drills, default: true },
  { id: 'weeklyGoal', ...en.features.weeklyGoal, default: true },
  { id: 'themes', ...en.features.themes, default: true },
  { id: 'leaderboard', ...en.features.leaderboard, default: true },
];

export const FEATURE_IDS: FeatureId[] = FEATURES.map((f) => f.id);

export const defaultFeatures = (): Record<FeatureId, boolean> =>
  Object.fromEntries(FEATURES.map((f) => [f.id, f.default])) as Record<FeatureId, boolean>;

/** A feature switched off must not render at all. */
export function isOn(store: Store, id: FeatureId): boolean {
  return store.getSettings().features[id];
}
