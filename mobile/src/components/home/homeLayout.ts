/**
 * Home layout model · the ordered, show/hide-able set of dashboard cards.
 * Pure logic only (no components) so hooks and the edit screen can share it.
 */

export type HomeCardKey =
  | 'coach'
  | 'workout'
  | 'weeklygoal'
  | 'calories'
  | 'hydration'
  | 'macros'
  | 'weight'
  | 'streak'
  | 'weekly'
  | 'mealplan'
  | 'records'
  | 'measurements';

export interface HomeLayoutItem {
  key: HomeCardKey;
  visible: boolean;
}

/** Canonical order + default visibility for a brand-new user (or null layout). */
export const DEFAULT_HOME_LAYOUT: HomeLayoutItem[] = [
  { key: 'coach', visible: true },
  { key: 'workout', visible: true },
  { key: 'weeklygoal', visible: true },
  { key: 'calories', visible: true },
  { key: 'hydration', visible: true },
  { key: 'macros', visible: true },
  { key: 'weekly', visible: true },
  { key: 'streak', visible: false },
  { key: 'mealplan', visible: false },
  { key: 'weight', visible: false },
  { key: 'records', visible: false },
  { key: 'measurements', visible: false },
];

const ALL_KEYS = DEFAULT_HOME_LAYOUT.map(i => i.key);

/**
 * Resolve a stored layout into a complete, valid, ordered list:
 * - drop entries whose key is no longer a real card,
 * - keep the saved order for known keys,
 * - append any card missing from the saved layout with its default visibility
 *   (so cards added in a future release show up · or are at least
 *   discoverable in edit mode · without a migration).
 */
export const resolveLayout = (saved: unknown): HomeLayoutItem[] => {
  if (!Array.isArray(saved)) return [...DEFAULT_HOME_LAYOUT];

  const seen = new Set<HomeCardKey>();
  const resolved: HomeLayoutItem[] = [];

  for (const raw of saved) {
    const key = (raw as { key?: string })?.key as HomeCardKey;
    if (!ALL_KEYS.includes(key) || seen.has(key)) continue;
    seen.add(key);
    resolved.push({ key, visible: (raw as { visible?: boolean })?.visible !== false });
  }

  for (const item of DEFAULT_HOME_LAYOUT) {
    if (!seen.has(item.key)) resolved.push({ key: item.key, visible: item.visible });
  }

  return resolved;
};
