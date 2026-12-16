import type { LoadItemType, LoadPoints } from '../settings.js';
import { parseInstantMs } from './dates.js';
import { LoadInputError } from './errors.js';
import { EXTERNAL_EVENT_SLOT_MINUTES } from './types.js';
import type { IsoInstant, LoadItem } from './types.js';

const SLOT_MS = EXTERNAL_EVENT_SLOT_MINUTES * 60_000;

/**
 * Points d'un événement externe : 1 par tranche de 2 h entamée, calculé en entiers (ms).
 * 0 min -> 0 ; 1 min -> 1 ; 2 h -> 1 ; 2 h 00 min 01 s -> 2 ; 4 h -> 2 ; 4 h 01 -> 3 ; 6 h -> 3.
 * Indépendant du fuseau (différence d'instants) et du changement d'heure.
 * @throws LoadInputError 'invalid-instant' (format), 'invalid-duration' (endsAt < startsAt)
 */
export function externalEventPoints(startsAt: IsoInstant, endsAt: IsoInstant): number {
  const startMs = parseInstantMs(startsAt);
  const endMs = parseInstantMs(endsAt);
  if (endMs < startMs) {
    throw new LoadInputError('invalid-duration', `${startsAt} > ${endsAt}`);
  }
  return Math.ceil((endMs - startMs) / SLOT_MS);
}

/**
 * Points d'un élément : perso = points portés tels quels (le type n'influe pas) ; externe = externalEventPoints.
 * @throws LoadInputError 'invalid-points' (perso : non entier sûr ou < 0) + erreurs d'externalEventPoints
 */
export function itemPoints(item: LoadItem): number {
  if (item.kind === 'external') return externalEventPoints(item.startsAt, item.endsAt);
  if (!Number.isSafeInteger(item.points) || item.points < 0) {
    throw new LoadInputError('invalid-points', String(item.points));
  }
  return item.points;
}

/** Pré-remplissage d'un formulaire : points par défaut du type (jamais utilisé par le calcul de charge). */
export function defaultPointsFor(type: LoadItemType, loadPoints: LoadPoints): number {
  return loadPoints[type];
}
