/** Statuts d'un objectif annuel (spec xt2.1) : pas de « terminé », la progression suffit. */
export const GOAL_STATUSES = ['active', 'archived'] as const;

export type GoalStatus = (typeof GOAL_STATUSES)[number];

export const PROGRESS_MIN = 0;
export const PROGRESS_MAX = 100;
export const YEAR_MIN = 2000;
export const YEAR_MAX = 2100;

export interface DefaultLifeDomain {
  readonly name: string;
  readonly emoji: string;
}

/** Domaines de vie créés par défaut (PRD §3). L'ordre donne la position 0..5. */
export const DEFAULT_LIFE_DOMAINS: readonly DefaultLifeDomain[] = Object.freeze([
  Object.freeze({ name: 'Santé', emoji: '🌿' }),
  Object.freeze({ name: 'Voyages', emoji: '✈️' }),
  Object.freeze({ name: 'Carrière', emoji: '🚀' }),
  Object.freeze({ name: 'Finances', emoji: '💰' }),
  Object.freeze({ name: 'Maison', emoji: '🏡' }),
  Object.freeze({ name: 'Relations', emoji: '💛' }),
]);

/** Vrai si la progression est un entier de 0 à 100. */
export function isValidProgress(value: number): boolean {
  return Number.isInteger(value) && value >= PROGRESS_MIN && value <= PROGRESS_MAX;
}

/** Vrai si l'année est un entier de 2000 à 2100. */
export function isValidGoalYear(value: number): boolean {
  return Number.isInteger(value) && value >= YEAR_MIN && value <= YEAR_MAX;
}

export function isGoalStatus(value: unknown): value is GoalStatus {
  return typeof value === 'string' && (GOAL_STATUSES as readonly string[]).includes(value);
}
