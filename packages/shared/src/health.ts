import { z } from 'zod';

/** Réponse de `GET /health` : 200 `ok`/`up`, 503 `error`/`down`. */
export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'error']),
  database: z.enum(['up', 'down']),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
