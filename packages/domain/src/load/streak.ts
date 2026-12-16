import { parseCalendarDate } from './dates.js';
import { LoadInputError } from './errors.js';
import type { LoadLevel, RedChainAlert, WeekLevel } from './types.js';

/**
 * Alertes d'enchaînement : une alerte par semaine rouge dont la semaine adjacente précédente
 * (weekStart exactement 7 jours avant) est présente et rouge. Une semaine absente casse la chaîne.
 * Exemples : [R,R] -> alerte sur la 2e ; [R,R,R] -> 2e et 3e ; [R,R,V,R,R] -> 2e et 5e ; [R,V,R], [R], [A,R], [R,A] -> aucune.
 * Résultat trié par weekStart croissant. Suite vide -> [].
 * PRÉCONDITION (appelants k4g.7 et k6b.6) : trier la suite par weekStart croissant AVANT l'appel, un weekStart par semaine
 * (lundi, 'YYYY-MM-DD'). Une suite non ordonnée n'est pas réordonnée : elle est rejetée.
 * @throws LoadInputError 'unordered-weeks' (non strictement croissant, doublon inclus) | 'invalid-date'
 */
export function findRedChainAlerts(weeks: readonly WeekLevel[]): readonly RedChainAlert[] {
  const alerts: RedChainAlert[] = [];
  let previous: { week: WeekLevel; day: number } | null = null;
  for (const week of weeks) {
    const day = parseCalendarDate(week.weekStart);
    if (previous !== null) {
      if (day <= previous.day) {
        throw new LoadInputError(
          'unordered-weeks',
          `${previous.week.weekStart} >= ${week.weekStart}`,
        );
      }
      if (week.level === 'red' && previous.week.level === 'red' && day - previous.day === 7) {
        alerts.push({ weekStart: week.weekStart, previousWeekStart: previous.week.weekStart });
      }
    }
    previous = { week, day };
  }
  return alerts;
}

/** Vrai si le niveau passe à rouge (before !== 'red' && after === 'red') : message non bloquant de k4g.7. */
export function crossedIntoRed(before: LoadLevel, after: LoadLevel): boolean {
  return before !== 'red' && after === 'red';
}
