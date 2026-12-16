import { isoWeekday, parseCalendarDate } from './dates.js';
import { LoadInputError } from './errors.js';
import { DEFAULT_WORKING_WEEKDAYS } from './types.js';
import type { CalendarDate, WeekCapacity, WeekCapacityInput } from './types.js';

export interface WeekCapacityDetail {
  capacity: WeekCapacity;
  /** Jours off ouvrés de la semaine, dédupliqués, triés par date croissante. */
  workingDaysOff: readonly CalendarDate[];
}

/** Capacité et jours off effectifs (interne, non réexporté par `load/index.ts`). */
export function analyzeWeekCapacity(input: WeekCapacityInput): WeekCapacityDetail {
  const { threshold } = input;
  if (!Number.isSafeInteger(threshold) || threshold <= 0) {
    throw new LoadInputError('invalid-threshold', String(threshold));
  }
  const weekdays = new Set<number>(input.workingWeekdays ?? DEFAULT_WORKING_WEEKDAYS);
  for (const weekday of weekdays) {
    if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7) {
      throw new LoadInputError('invalid-weekday', String(weekday));
    }
  }
  const workingDates = new Set<CalendarDate>();
  for (const date of input.weekDays) {
    if (weekdays.has(isoWeekday(date))) workingDates.add(date);
  }
  const offDates = new Set<CalendarDate>();
  for (const date of input.daysOff) {
    parseCalendarDate(date);
    if (workingDates.has(date)) offDates.add(date);
  }
  const workingDays = workingDates.size;
  const availableDays = workingDays - offDates.size;
  return {
    capacity: {
      threshold,
      workingDays,
      availableDays,
      value: availableDays === 0 ? 0 : (threshold * availableDays) / workingDays,
    },
    workingDaysOff: [...offDates].sort(),
  };
}

/**
 * Capacité d'une semaine = seuil × (jours ouvrés non off ÷ jours ouvrés), non arrondie.
 * workingDays 0 ou availableDays 0 -> value 0 (pas de division par zéro).
 * Exemples (seuil 12) : 5 ouvrés/0 off -> 12 ; 5/1 off -> 9,6 ; 3 ouvrés/1 off -> 8 ; 5/5 off -> 0.
 * @throws LoadInputError 'invalid-threshold' | 'invalid-date' | 'invalid-weekday'
 */
export function computeWeekCapacity(input: WeekCapacityInput): WeekCapacity {
  return analyzeWeekCapacity(input).capacity;
}
