/** Types d'éléments qui comptent dans la charge (PRD §5.1). */
export const LOAD_ITEM_TYPES = ['appointment', 'outing', 'todo', 'sport'] as const;

export type LoadItemType = (typeof LOAD_ITEM_TYPES)[number];

export type LoadPoints = Record<LoadItemType, number>;

export interface UserSettingsDefaults {
  timezone: string;
  /** 1 = lundi … 7 = dimanche. */
  weekStart: number;
  /** 1 = lundi … 7 = dimanche. */
  reviewDay: number;
  loadThreshold: number;
  loadPoints: LoadPoints;
}

/** Réglages par défaut d'un utilisateur (PRD §5.1, §5.5, §13). */
export const DEFAULT_USER_SETTINGS: Readonly<UserSettingsDefaults> = Object.freeze({
  timezone: 'Europe/Paris',
  weekStart: 1,
  reviewDay: 7,
  loadThreshold: 12,
  loadPoints: Object.freeze({ appointment: 1, outing: 1, todo: 1, sport: 1 }),
});
