export type LoadInputErrorCode =
  | 'invalid-date' // chaîne qui n'est pas une date calendaire YYYY-MM-DD réelle
  | 'invalid-instant' // instant ISO mal formé ou hors bornes
  | 'invalid-duration' // endsAt < startsAt
  | 'invalid-threshold' // seuil non entier sûr > 0
  | 'invalid-points' // points non entier sûr >= 0
  | 'invalid-weekday' // workingWeekdays contient autre chose qu'un entier 1..7
  | 'unordered-weeks' // suite de semaines non strictement croissante (doublons inclus)
  | 'duplicate-week' // proposeMove : deux semaines avec le même weekStart
  | 'invalid-capacity' // WeekCapacity incohérente (jours non entiers, availableDays > workingDays, value fausse)
  | 'invalid-item' // élément de charge de type ou de nature (kind) inconnu
  | 'invalid-week-days' // weekDays : dates en doublon ou étalées sur plus de 7 jours
  | 'unsafe-arithmetic'; // un produit entier dépasse Number.MAX_SAFE_INTEGER

/** Entrée invalide du calcul de charge : erreur de programmation, pas un cas métier. */
export class LoadInputError extends Error {
  readonly code: LoadInputErrorCode;
  /** Valeur fautive (affichage/diagnostic), jamais interprétée. */
  readonly detail: string;

  constructor(code: LoadInputErrorCode, detail: string) {
    super(`${code}: ${detail}`);
    this.name = 'LoadInputError';
    this.code = code;
    this.detail = detail;
  }
}
