import { apiErrorSchema } from '@numee/shared';
import { t } from '../i18n';

/** Schéma minimal attendu (compatible Zod) : le client ne dépend pas de la bibliothèque. */
export interface ResponseSchema<T> {
  safeParse(data: unknown): { success: true; data: T } | { success: false };
}

/** Erreur d'appel API avec un message déjà en français. */
export class ApiRequestError extends Error {
  readonly status: number | null;

  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
  }
}

export const API_TIMEOUT_MS = 10_000;

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

/** GET relatif à `/api` (même origine, cookies de session), réponse validée par `schema`. */
export async function apiGet<T>(path: string, schema: ResponseSchema<T>): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      credentials: 'same-origin',
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
    });
  } catch {
    throw new ApiRequestError(t('errors.network'));
  }

  const body = await readJson(response);

  if (!response.ok) {
    const apiError = apiErrorSchema.safeParse(body);
    if (apiError.success) throw new ApiRequestError(apiError.data.message, response.status);
    const message = response.status === 503 ? t('errors.unavailable') : t('errors.unknown');
    throw new ApiRequestError(message, response.status);
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new ApiRequestError(t('errors.invalidResponse'), response.status);
  return parsed.data;
}
