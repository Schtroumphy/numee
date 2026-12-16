import type { LoadItemType } from '../settings.js';

/** Date calendaire sans fuseau, `YYYY-MM-DD` (ex. '2026-12-16'). */
export type CalendarDate = string;
/** Instant ISO 8601 : `YYYY-MM-DDTHH:mm[:ss[.f à fffffffff]]` suivi de `Z`, `±HH:MM` ou `±HHMM` (−12:00 à +14:00). */
export type IsoInstant = string;
/** Jour ISO : 1 = lundi … 7 = dimanche. */
export type IsoWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const LOAD_LEVELS = ['green', 'amber', 'red'] as const;
export type LoadLevel = (typeof LOAD_LEVELS)[number];

/** Lun-ven. Gelé. */
export const DEFAULT_WORKING_WEEKDAYS: readonly IsoWeekday[] = Object.freeze([1, 2, 3, 4, 5]);
/** Un point par tranche de 2 h entamée. */
export const EXTERNAL_EVENT_SLOT_MINUTES = 120;
/** Ambre dès 70 % de la capacité (inclus). */
export const AMBER_FROM_PERCENT = 70;
/** Rouge au-delà de 100 % de la capacité (100 % exactement reste ambre). */
export const RED_ABOVE_PERCENT = 100;

export interface PersonalLoadItem {
  kind: 'personal';
  id: string;
  type: LoadItemType;
  /** Points portés par l'élément (0 à 5 validé à la saisie ; le domaine exige seulement un entier >= 0). */
  points: number;
}
export interface ExternalLoadItem {
  kind: 'external';
  id: string;
  startsAt: IsoInstant;
  endsAt: IsoInstant;
}
export type LoadItem = PersonalLoadItem | ExternalLoadItem;

export interface WeekCapacityInput {
  /** Dates de la semaine (typiquement 7) : distinctes et dans une fenêtre de 7 jours (sinon 'invalid-week-days') ; ordre libre. */
  weekDays: readonly CalendarDate[];
  /** Jours off de l'utilisatrice. Tout jour absent de weekDays ou non ouvré est sans effet. */
  daysOff: readonly CalendarDate[];
  /** Défaut : DEFAULT_WORKING_WEEKDAYS. Doublons dédupliqués. */
  workingWeekdays?: readonly IsoWeekday[];
  /** Seuil de charge (entier > 0). */
  threshold: number;
}

export interface WeekCapacity {
  threshold: number;
  /** Jours de weekDays dont le jour ISO est ouvré (dédupliqués). */
  workingDays: number;
  /** Jours ouvrés non off. 0 <= availableDays <= workingDays. */
  availableDays: number;
  /** threshold * availableDays / workingDays, non arrondi ; 0 si workingDays === 0. */
  value: number;
}

export type LoadReason =
  | { code: 'no-working-day' } // workingDays === 0
  | { code: 'all-days-off' } // workingDays > 0 et availableDays === 0
  | { code: 'day-off'; date: CalendarDate } // un par jour off ouvré de la semaine, triés par date croissante
  | { code: 'zero-point-item'; itemId: string }; // un par élément à 0 point, dans l'ordre d'entrée

export interface WeekLoadInput extends WeekCapacityInput {
  /** Éléments de la semaine uniquement (ni frigo, ni non placés). */
  items: readonly LoadItem[];
}

export interface WeekLoad {
  /** personalPoints + externalPoints. */
  points: number;
  personalPoints: number;
  externalPoints: number;
  /** Points des éléments perso par type (les 4 clés de LOAD_ITEM_TYPES toujours présentes, 0 par défaut). */
  byType: Record<LoadItemType, number>;
  capacity: WeekCapacity;
  /** points / capacity.value non arrondi ; null si capacity.value === 0. Informatif : ne décide jamais du niveau (les couleurs se décident par `level`, jamais par `ratio`). */
  ratio: number | null;
  level: LoadLevel;
  /** Ordre : no-working-day | all-days-off d'abord, puis day-off (par date), puis zero-point-item. */
  reasons: readonly LoadReason[];
}

export interface WeekLevel {
  /** Premier jour de la semaine. */
  weekStart: CalendarDate;
  level: LoadLevel;
}
export interface RedChainAlert {
  /** Semaine rouge portant l'alerte (seconde de la paire). */
  weekStart: CalendarDate;
  /** Semaine rouge adjacente qui la précède. */
  previousWeekStart: CalendarDate;
}

export interface MonthWeek {
  weekStart: CalendarDate;
  points: number;
  capacity: WeekCapacity;
}
export interface MoveProposal {
  /** Semaine d'arrivée proposée. */
  toWeekStart: CalendarDate;
  /** Pourcentage de remplissage de la semaine d'arrivée (null si capacité 0). Informatif. */
  fillRatio: number | null;
  /** Niveau actuel de la semaine d'arrivée. */
  level: LoadLevel;
}
