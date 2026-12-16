import { describe, expect, it } from 'vitest';
import { LoadInputError } from './errors.js';
import { daysBetween, isoWeekday, parseCalendarDate, parseInstantMs } from './dates.js';

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (error) {
    return error instanceof LoadInputError ? error.code : `autre:${String(error)}`;
  }
  return undefined;
}

describe('parseCalendarDate', () => {
  it('compte les jours depuis 1970-01-01', () => {
    expect(parseCalendarDate('1970-01-01')).toBe(0);
    expect(parseCalendarDate('1970-01-02')).toBe(1);
    expect(parseCalendarDate('1969-12-31')).toBe(-1);
    expect(parseCalendarDate('2000-01-01')).toBe(10957);
    expect(parseCalendarDate('0001-01-01')).toBe(-719162);
    expect(parseCalendarDate('9999-12-31')).toBe(2932896);
    expect(parseCalendarDate('2026-12-16')).toBe(Date.UTC(2026, 11, 16) / 86_400_000);
  });

  it('accepte les 29 février des années bissextiles', () => {
    expect(codeOf(() => parseCalendarDate('2024-02-29'))).toBeUndefined();
    expect(codeOf(() => parseCalendarDate('2000-02-29'))).toBeUndefined();
  });

  it.each([
    '2100-02-29',
    '2025-02-29',
    '1900-02-29',
    '2026-02-30',
    '2026-04-31',
    '2026-13-01',
    '2026-00-10',
    '2026-12-00',
    '2026-12-32',
    '0000-01-01',
    '2026-1-1',
    '26-12-16',
    ' 2026-12-16',
    '2026-12-16 ',
    '2026-12-16T00:00',
    '2026/12/16',
    '',
    'demain',
  ])('rejette %j avec invalid-date', (value) => {
    expect(codeOf(() => parseCalendarDate(value))).toBe('invalid-date');
  });
});

describe('isoWeekday', () => {
  it('donne 1 pour lundi et 7 pour dimanche', () => {
    expect(isoWeekday('2026-12-14')).toBe(1);
    expect(isoWeekday('2026-12-15')).toBe(2);
    expect(isoWeekday('2026-12-16')).toBe(3);
    expect(isoWeekday('2026-12-17')).toBe(4);
    expect(isoWeekday('2026-12-18')).toBe(5);
    expect(isoWeekday('2026-12-19')).toBe(6);
    expect(isoWeekday('2026-12-20')).toBe(7);
  });

  it('couvre les jours avant 1970 et les années limites', () => {
    expect(isoWeekday('1970-01-01')).toBe(4);
    expect(isoWeekday('1969-12-31')).toBe(3);
    expect(isoWeekday('0001-01-01')).toBe(1);
  });

  it('rejette une date invalide', () => {
    expect(codeOf(() => isoWeekday('2026-02-30'))).toBe('invalid-date');
  });
});

describe('daysBetween', () => {
  it('est positif quand to est après from et négatif sinon', () => {
    expect(daysBetween('2026-12-14', '2026-12-21')).toBe(7);
    expect(daysBetween('2026-12-21', '2026-12-14')).toBe(-7);
    expect(daysBetween('2026-12-14', '2026-12-14')).toBe(0);
  });

  it('enjambe les fins de mois et d’année, y compris bissextile', () => {
    expect(daysBetween('2026-12-28', '2027-01-04')).toBe(7);
    expect(daysBetween('2024-02-28', '2024-03-01')).toBe(2);
    expect(daysBetween('2025-02-28', '2025-03-01')).toBe(1);
  });

  it('rejette une date invalide d’un côté ou de l’autre', () => {
    expect(codeOf(() => daysBetween('x', '2026-12-14'))).toBe('invalid-date');
    expect(codeOf(() => daysBetween('2026-12-14', '2026-13-01'))).toBe('invalid-date');
  });
});

describe('parseInstantMs', () => {
  it('lit Z, les décalages et les fractions', () => {
    expect(parseInstantMs('1970-01-01T00:00Z')).toBe(0);
    expect(parseInstantMs('1970-01-01T00:00:00Z')).toBe(0);
    expect(parseInstantMs('1970-01-01T00:00:01Z')).toBe(1000);
    expect(parseInstantMs('1970-01-01T00:00:01.5Z')).toBe(1500);
    expect(parseInstantMs('1970-01-01T00:00:01.25Z')).toBe(1250);
    expect(parseInstantMs('1970-01-01T00:00:01.123Z')).toBe(1123);
    expect(parseInstantMs('1970-01-02T00:00:00+01:00')).toBe(82_800_000);
    expect(parseInstantMs('1970-01-01T00:00:00-02:30')).toBe(9_000_000);
    expect(parseInstantMs('2026-12-16T10:30Z')).toBe(Date.UTC(2026, 11, 16, 10, 30));
  });

  it('donne le même instant pour des écritures équivalentes', () => {
    expect(parseInstantMs('2026-12-16T10:00:00+01:00')).toBe(
      parseInstantMs('2026-12-16T09:00:00Z'),
    );
    expect(parseInstantMs('2026-12-16T23:30:00-05:00')).toBe(
      parseInstantMs('2026-12-17T04:30:00Z'),
    );
  });

  it('gère les instants avant 1970', () => {
    expect(parseInstantMs('1969-12-31T23:59:59Z')).toBe(-1000);
  });

  it('tronque la fraction de 4 à 9 chiffres à la milliseconde', () => {
    expect(parseInstantMs('1970-01-01T00:00:01.1234Z')).toBe(1123);
    expect(parseInstantMs('1970-01-01T00:00:01.123999999Z')).toBe(1123);
    expect(parseInstantMs('1970-01-01T00:00:01.000000001Z')).toBe(1000);
    expect(parseInstantMs('1970-01-01T00:00:01.9999Z')).toBe(1999);
  });

  it('accepte les décalages ±HHMM comme ±HH:MM, aux bornes −12:00 et +14:00', () => {
    expect(parseInstantMs('1970-01-02T00:00:00+0100')).toBe(82_800_000);
    expect(parseInstantMs('1970-01-01T00:00:00-0230')).toBe(9_000_000);
    expect(parseInstantMs('1970-01-02T00:00:00+14:00')).toBe(86_400_000 - 14 * 3_600_000);
    expect(parseInstantMs('1970-01-01T00:00:00-12:00')).toBe(12 * 3_600_000);
    expect(parseInstantMs('1970-01-01T00:00:00+1400')).toBe(-14 * 3_600_000);
    expect(parseInstantMs('1970-01-01T00:00:00-1200')).toBe(12 * 3_600_000);
    expect(parseInstantMs('1970-01-01T00:00:00+00:00')).toBe(0);
    expect(parseInstantMs('1970-01-01T00:00:00-00:00')).toBe(0);
  });

  it.each([
    '2026-12-16T10:00',
    '2026-12-16T10:00:00',
    '2026-12-16',
    '2026-12-16T10Z',
    '2026-12-16 10:00Z',
    '2026-12-16T24:00:00Z',
    '2026-12-16T25:00:00Z',
    '2026-12-16T10:60:00Z',
    '2026-12-16T10:00:60Z',
    '2026-12-16T10:00:00.Z',
    '2026-12-16T10:00:00.1234567890Z',
    '2026-12-16T10:00:00+14:01',
    '2026-12-16T10:00:00+1401',
    '2026-12-16T10:00:00+15:00',
    '2026-12-16T10:00:00-12:01',
    '2026-12-16T10:00:00-1201',
    '2026-12-16T10:00:00-13:00',
    '2026-12-16T10:00:00+01:60',
    '2026-12-16T10:00:00+01:0',
    '2026-12-16T10:00:00+01',
    '2026-02-30T10:00:00Z',
    '2026-12-16T10:00:00z',
    ' 2026-12-16T10:00:00Z',
    '',
    'maintenant',
  ])('rejette %j avec invalid-instant', (value) => {
    expect(codeOf(() => parseInstantMs(value))).toBe('invalid-instant');
  });
});
