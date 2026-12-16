import { parseCalendarDate } from './dates.js';
import { LoadInputError } from './errors.js';
import { compareFill, fillRatio, levelFor } from './level.js';
import type { CalendarDate, MonthWeek, MoveProposal } from './types.js';

/**
 * Semaine d'arrivée proposée pour l'alerte portée par `alertWeekStart` : semaine la plus légère
 * (plus faible pourcentage de remplissage via compareFill) parmi `monthWeeks`, la semaine en alerte exclue.
 * Égalité : plus proche en jours de la semaine en alerte, puis weekStart le plus tôt.
 * Les semaines toutes rouges : la plus légère est quand même proposée. Aucune autre semaine -> null.
 * `alertWeekStart` peut être absent de `monthWeeks`. Pur, ne mute pas l'entrée.
 * @throws LoadInputError 'duplicate-week' | 'invalid-date' | 'invalid-points'
 */
export function proposeMove(
  alertWeekStart: CalendarDate,
  monthWeeks: readonly MonthWeek[],
): MoveProposal | null {
  const alertDay = parseCalendarDate(alertWeekStart);
  const seen = new Set<number>();
  let best: { week: MonthWeek; day: number } | null = null;
  for (const week of monthWeeks) {
    const day = parseCalendarDate(week.weekStart);
    if (seen.has(day)) throw new LoadInputError('duplicate-week', week.weekStart);
    seen.add(day);
    fillRatio(week.points, week.capacity); // valide les points de toutes les semaines
    if (day === alertDay) continue;
    if (best === null || isBetter(week, day, best, alertDay)) best = { week, day };
  }
  if (best === null) return null;
  const { week } = best;
  return {
    toWeekStart: week.weekStart,
    fillRatio: fillRatio(week.points, week.capacity),
    level: levelFor(week.points, week.capacity),
  };
}

/** Plus légère, puis plus proche de la semaine en alerte, puis plus tôt. */
function isBetter(
  week: MonthWeek,
  day: number,
  best: { week: MonthWeek; day: number },
  alertDay: number,
): boolean {
  const fill = compareFill(week, best.week);
  if (fill !== 0) return fill < 0;
  const distance = Math.abs(day - alertDay);
  const bestDistance = Math.abs(best.day - alertDay);
  return distance !== bestDistance ? distance < bestDistance : day < best.day;
}
