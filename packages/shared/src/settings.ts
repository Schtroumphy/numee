import { z } from 'zod';

const day = z.number().int().min(1).max(7);

/** Réglages d'un utilisateur tels que renvoyés par l'API (sans `user_id`). */
export const userSettingsSchema = z.object({
  id: z.string(),
  timezone: z.string(),
  weekStart: day,
  reviewDay: day,
  loadThreshold: z.number().int().positive(),
  loadPoints: z.object({
    appointment: z.number(),
    outing: z.number(),
    todo: z.number(),
    sport: z.number(),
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
    timezone: z.string().min(1, 'Le fuseau horaire est requis.'),
    weekStart: day,
    reviewDay: day,
    loadThreshold: z.number().int().positive(),
    loadPoints: z.object({
      appointment: z.number().min(0),
      outing: z.number().min(0),
      todo: z.number().min(0),
      sport: z.number().min(0),
    }),
  })
  .partial()
  .strict();

export type UpdateUserSettingsInput = z.infer<typeof updateUserSettingsSchema>;
