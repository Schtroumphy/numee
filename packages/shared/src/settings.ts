import { z } from 'zod';

/** Bornes alignées sur la table `user_settings` (colonne smallint) et le PRD §5.1 (points de 0 à 5). */
export const LOAD_THRESHOLD_MAX = 32767;
export const LOAD_POINTS_MAX = 5;
export const TIMEZONE_MAX_LENGTH = 64;

const day = z.number().int().min(1).max(7);
const loadThreshold = z.number().int().positive().max(LOAD_THRESHOLD_MAX);
const points = z.number().int().min(0).max(LOAD_POINTS_MAX);

/** Vrai si `value` est un identifiant de fuseau IANA connu de l'environnement. */
export function isIanaTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('fr', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const timezone = z
  .string()
  .min(1, 'Le fuseau horaire est requis.')
  .max(TIMEZONE_MAX_LENGTH, 'Le fuseau horaire est trop long.')
  .refine(isIanaTimezone, 'Fuseau horaire inconnu (ex. Europe/Paris).');

/** Réglages d'un utilisateur tels que renvoyés par l'API (sans `user_id`). */
export const userSettingsSchema = z.object({
  id: z.string(),
  timezone: z.string(),
  weekStart: day,
  reviewDay: day,
  loadThreshold,
  loadPoints: z.object({
    appointment: points,
    outing: points,
    todo: points,
    sport: points,
  }),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type UserSettingsOutput = z.infer<typeof userSettingsSchema>;

/**
 * Mise à jour partielle des réglages. `.strict()` : un `user_id`/`userId` (ou tout champ inconnu)
 * est rejeté en 400, jamais ignoré silencieusement.
 */
export const updateUserSettingsSchema = z
  .object({
    timezone,
    weekStart: day,
    reviewDay: day,
    loadThreshold,
    loadPoints: z.object({
      appointment: points,
      outing: points,
      todo: points,
      sport: points,
    }),
  })
  .partial()
  .strict();

export type UpdateUserSettingsInput = z.infer<typeof updateUserSettingsSchema>;
