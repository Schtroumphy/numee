import { z } from 'zod';

/** Champ en cause dans un 400 : chemin (ex. `loadThreshold`) et message français. */
export const fieldErrorSchema = z.object({
  field: z.string(),
  message: z.string(),
});

export type FieldError = z.infer<typeof fieldErrorSchema>;

/** Format d'erreur uniforme de l'API (ADR 0005 §2). */
export const apiErrorSchema = z.object({
  error: z.string(),
  message: z.string(),
  details: z.array(fieldErrorSchema).optional(),
});

export type ApiError = z.infer<typeof apiErrorSchema>;
