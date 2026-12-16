import { LOAD_ITEM_TYPES } from '../settings.js';
import type { LoadItemType } from '../settings.js';
import { analyzeWeekCapacity } from './capacity.js';
import { fillRatio, levelFor } from './level.js';
import { itemPoints } from './points.js';
import type { LoadReason, WeekLoad, WeekLoadInput } from './types.js';

/**
 * Score, capacité, ratio, niveau et raisons d'une semaine. Pure, déterministe, n'altère pas ses entrées.
 * Les éléments sur un jour off gardent leurs points. Idempotente (mêmes entrées -> mêmes sorties).
 * Résultat sérialisable en JSON (aucun NaN/Infinity/undefined).
 * @throws LoadInputError (voir types d'erreurs des fonctions appelées)
 */
export function computeWeekLoad(input: WeekLoadInput): WeekLoad {
  const { capacity, workingDaysOff } = analyzeWeekCapacity(input);
  const byType = Object.fromEntries(LOAD_ITEM_TYPES.map((type) => [type, 0])) as Record<
    LoadItemType,
    number
  >;
  let personalPoints = 0;
  let externalPoints = 0;
  const zeroPointReasons: LoadReason[] = [];
  for (const item of input.items) {
    const points = itemPoints(item);
    if (item.kind === 'personal') {
      personalPoints += points;
      byType[item.type] += points;
    } else {
      externalPoints += points;
    }
    if (points === 0) zeroPointReasons.push({ code: 'zero-point-item', itemId: item.id });
  }
  const points = personalPoints + externalPoints;
  const reasons: LoadReason[] = [];
  if (capacity.workingDays === 0) reasons.push({ code: 'no-working-day' });
  else if (capacity.availableDays === 0) reasons.push({ code: 'all-days-off' });
  for (const date of workingDaysOff) reasons.push({ code: 'day-off', date });
  reasons.push(...zeroPointReasons);
  return {
    points,
    personalPoints,
    externalPoints,
    byType,
    capacity,
    ratio: fillRatio(points, capacity),
    level: levelFor(points, capacity),
    reasons,
  };
}
