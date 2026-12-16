import { LoadInputError } from './errors.js';
import type { CalendarDate, IsoInstant, IsoWeekday } from './types.js';

const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 86_400_000;

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const INSTANT_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(?:(Z)|([+-])(\d{2}):?(\d{2}))$/;

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31;
}

/** Jours depuis 1970-01-01 d'une date grégorienne déjà validée (algorithme « days from civil »). */
function daysFromCivil(year: number, month: number, day: number): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yearOfEra = y - era * 400;
  const shiftedMonth = month > 2 ? month - 3 : month + 9;
  const dayOfYear = Math.floor((153 * shiftedMonth + 2) / 5) + day - 1;
  const dayOfEra =
    yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
  return era * 146_097 + dayOfEra - 719_468;
}

function isRealDate(year: number, month: number, day: number): boolean {
  return year >= 1 && month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

/** Décalage UTC valide : −12:00 à +14:00 (`Z` et absence de décalage = +00:00). */
function isValidOffset(sign: string | undefined, totalMinutes: number): boolean {
  return totalMinutes <= (sign === '-' ? 12 * 60 : 14 * 60);
}

/** Valide `YYYY-MM-DD` (année 0001-9999, mois/jour réels, bissextiles) et retourne le nombre de jours depuis 1970-01-01. @throws LoadInputError 'invalid-date' */
export function parseCalendarDate(date: CalendarDate): number {
  const match = DATE_PATTERN.exec(date);
  const year = Number(match?.[1]);
  const month = Number(match?.[2]);
  const day = Number(match?.[3]);
  if (match === null || !isRealDate(year, month, day)) {
    throw new LoadInputError('invalid-date', date);
  }
  return daysFromCivil(year, month, day);
}

/** Jour ISO (1 = lundi … 7 = dimanche) d'une date calendaire. @throws 'invalid-date' */
export function isoWeekday(date: CalendarDate): IsoWeekday {
  const days = parseCalendarDate(date);
  // 1970-01-01 était un jeudi (4).
  return (((((days + 3) % 7) + 7) % 7) + 1) as IsoWeekday;
}

/** Jours entiers de `from` à `to` (positif si to > from). @throws 'invalid-date' */
export function daysBetween(from: CalendarDate, to: CalendarDate): number {
  return parseCalendarDate(to) - parseCalendarDate(from);
}

/** Instant ISO -> millisecondes depuis l'époque, par calcul entier (sans Date). Exige T, minutes, et Z ou ±HH:MM / ±HHMM (−12:00 à +14:00) ; secondes 00-59 ; fraction de 1 à 9 chiffres, tronquée à la milliseconde. 24:00 refusé. @throws LoadInputError 'invalid-instant' */
export function parseInstantMs(instant: IsoInstant): number {
  const match = INSTANT_PATTERN.exec(instant);
  const year = Number(match?.[1]);
  const month = Number(match?.[2]);
  const day = Number(match?.[3]);
  const hours = Number(match?.[4]);
  const minutes = Number(match?.[5]);
  const seconds = Number(match?.[6] ?? 0);
  const millis = Number((match?.[7] ?? '').slice(0, 3).padEnd(3, '0'));
  const offsetHours = Number(match?.[10] ?? 0);
  const offsetMinutes = Number(match?.[11] ?? 0);
  if (
    match === null ||
    !isRealDate(year, month, day) ||
    hours > 23 ||
    minutes > 59 ||
    seconds > 59 ||
    offsetMinutes > 59 ||
    !isValidOffset(match?.[9], offsetHours * 60 + offsetMinutes)
  ) {
    throw new LoadInputError('invalid-instant', instant);
  }
  const offsetMs =
    (offsetHours * MS_PER_HOUR + offsetMinutes * MS_PER_MINUTE) * (match[9] === '-' ? -1 : 1);
  return (
    daysFromCivil(year, month, day) * MS_PER_DAY +
    hours * MS_PER_HOUR +
    minutes * MS_PER_MINUTE +
    seconds * 1000 +
    millis -
    offsetMs
  );
}
