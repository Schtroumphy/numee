import { LoadInputError } from './errors.js';
import { AMBER_FROM_PERCENT, RED_ABOVE_PERCENT } from './types.js';
import type { LoadLevel, WeekCapacity } from './types.js';

function assertPoints(points: number): void {
  if (!Number.isSafeInteger(points) || points < 0) {
    throw new LoadInputError('invalid-points', String(points));
  }
}

function assertSafe(...values: number[]): void {
  if (!values.every((value) => Number.isSafeInteger(value))) {
    throw new LoadInputError('unsafe-arithmetic', values.join(', '));
  }
}

/** Cohérence interne d'une capacité (produite par computeWeekCapacity ; une valeur forgée est une erreur de programmation). */
function assertCapacity(capacity: WeekCapacity): void {
  const { threshold, workingDays, availableDays, value } = capacity;
  if (!Number.isSafeInteger(threshold) || threshold <= 0) {
    throw new LoadInputError('invalid-threshold', String(threshold));
  }
  const expectedValue = availableDays === 0 ? 0 : (threshold * availableDays) / workingDays;
  if (
    !Number.isSafeInteger(workingDays) ||
    !Number.isSafeInteger(availableDays) ||
    availableDays < 0 ||
    availableDays > workingDays ||
    value !== expectedValue
  ) {
    throw new LoadInputError(
      'invalid-capacity',
      `${threshold}/${workingDays}/${availableDays}/${value}`,
    );
  }
}

/**
 * Niveau par comparaison en ENTIERS (jamais de flottant) :
 * capacité nulle : points === 0 ? 'green' : 'red' ;
 * sinon green ⇔ 100·p·W < 70·T·A ; red ⇔ p·W > T·A ; amber sinon.
 * Bornes : exactement 70 % -> amber ; exactement 100 % -> amber ; au-delà -> red.
 * @throws LoadInputError 'invalid-points' | 'invalid-threshold' | 'invalid-capacity' | 'unsafe-arithmetic'
 */
export function levelFor(points: number, capacity: WeekCapacity): LoadLevel {
  assertPoints(points);
  assertCapacity(capacity);
  if (capacity.availableDays === 0) return points === 0 ? 'green' : 'red';
  const filled = 100 * points * capacity.workingDays;
  const available = capacity.threshold * capacity.availableDays;
  const amberFrom = AMBER_FROM_PERCENT * available;
  const redAbove = RED_ABOVE_PERCENT * available;
  assertSafe(filled, amberFrom, redAbove);
  if (filled < amberFrom) return 'green';
  return filled > redAbove ? 'red' : 'amber';
}

/** points / capacity.value non arrondi, null si capacity.value === 0. @throws 'invalid-points' | 'invalid-threshold' | 'invalid-capacity' */
export function fillRatio(points: number, capacity: WeekCapacity): number | null {
  assertPoints(points);
  assertCapacity(capacity);
  return capacity.value === 0 ? null : points / capacity.value;
}

/**
 * Compare le remplissage de deux semaines (négatif si `a` est plus légère, 0 si égales, positif sinon),
 * par produits croisés entiers. Capacité nulle : score 0 = 0 % ; score > 0 = plus chargée que toute capacité non nulle,
 * deux capacités nulles à score > 0 sont égales.
 */
export function compareFill(
  a: { points: number; capacity: WeekCapacity },
  b: { points: number; capacity: WeekCapacity },
): number {
  assertPoints(a.points);
  assertPoints(b.points);
  assertCapacity(a.capacity);
  assertCapacity(b.capacity);
  const aOverflows = a.capacity.availableDays === 0 && a.points > 0;
  const bOverflows = b.capacity.availableDays === 0 && b.points > 0;
  if (aOverflows || bOverflows) return Number(aOverflows) - Number(bOverflows);
  // Fraction numérateur/dénominateur : points·W / (T·A), ou 0/1 pour une capacité nulle (score 0).
  const aNum = a.capacity.availableDays === 0 ? 0 : a.points * a.capacity.workingDays;
  const aDen = a.capacity.availableDays === 0 ? 1 : a.capacity.threshold * a.capacity.availableDays;
  const bNum = b.capacity.availableDays === 0 ? 0 : b.points * b.capacity.workingDays;
  const bDen = b.capacity.availableDays === 0 ? 1 : b.capacity.threshold * b.capacity.availableDays;
  const left = aNum * bDen;
  const right = bNum * aDen;
  assertSafe(aNum, aDen, bNum, bDen, left, right);
  return left < right ? -1 : left > right ? 1 : 0;
}
