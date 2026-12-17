import { apiErrorSchema } from '@numee/shared';
import { t } from '../i18n';

/** Schéma minimal attendu (compatible Zod) : le client ne dépend pas de la bibliothèque. */
export interface ResponseSchema<T> {
  safeParse(data: unknown): { success: true; data: T } | { success: false };
}

/** Erreur d'appel API avec un message déjà en français. */
export class ApiRequestError extends Error {
  readonly status: number | null;
  /** Code stable de l'API (champ `error`), `null` si absent (réseau, corps inattendu). */
  readonly code: string | null;
  /** Délai conseillé avant de réessayer (429), en secondes ; `null` si absent ou illisible. */
  readonly retryAfterSeconds: number | null;
  /** Chemin relatif à `/api` de l'appel en échec (`null` si inconnu). */
  readonly path: string | null;

  constructor(
    message: string,
    status: number | null = null,
    code: string | null = null,
    retryAfterSeconds: number | null = null,
    path: string | null = null,
  ) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
    this.path = path;
  }
}

export const API_TIMEOUT_MS = 10_000;
/** Dépôt d'image : jusqu'à 5 Mio, délai plus large. */
export const UPLOAD_TIMEOUT_MS = 60_000;

/** Code stable de l'API pour une image refusée (type, taille). */
export const IMAGE_REJECTED_CODE = 'image_rejected';

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

/** `Retry-After` en secondes (entier ou date HTTP) ; `null` si absent ou invalide. */
function parseRetryAfter(value: string | null, now = Date.now()): number | null {
  if (value === null) return null;
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  const date = Date.parse(trimmed);
  if (Number.isNaN(date)) return null;
  return Math.max(0, Math.ceil((date - now) / 1000));
}

async function request<T>(
  path: string,
  init: RequestInit,
  schema: ResponseSchema<T>,
  timeoutMs = API_TIMEOUT_MS,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      ...init,
      credentials: 'same-origin',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new ApiRequestError(t('errors.network'), null, null, null, path);
  }

  const body = await readJson(response);

  if (!response.ok) {
    const apiError = apiErrorSchema.safeParse(body);
    if (apiError.success) {
      throw new ApiRequestError(
        apiError.data.message,
        response.status,
        apiError.data.error,
        parseRetryAfter(response.headers.get('retry-after')),
        path,
      );
    }
    // 413 de nginx (corps > limite) : HTML sans JSON, même message que l'API.
    if (response.status === 413) {
      throw new ApiRequestError(
        t('goals.errors.imageRejected'),
        413,
        IMAGE_REJECTED_CODE,
        null,
        path,
      );
    }
    const message = response.status === 503 ? t('errors.unavailable') : t('errors.unknown');
    throw new ApiRequestError(
      message,
      response.status,
      null,
      parseRetryAfter(response.headers.get('retry-after')),
      path,
    );
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success)
    throw new ApiRequestError(t('errors.invalidResponse'), response.status, null, null, path);
  return parsed.data;
}

/** GET relatif à `/api` (même origine, cookies de session), réponse validée par `schema`. */
export function apiGet<T>(path: string, schema: ResponseSchema<T>): Promise<T> {
  return request(path, {}, schema);
}

/** POST JSON relatif à `/api` (même origine, cookies de session), réponse validée par `schema`. */
export function apiPost<T>(path: string, body: unknown, schema: ResponseSchema<T>): Promise<T> {
  return request(
    path,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    schema,
  );
}

/** POST sans corps (actions : archiver, désarchiver). */
export function apiPostAction<T>(path: string, schema: ResponseSchema<T>): Promise<T> {
  return request(path, { method: 'POST' }, schema);
}

/** PUT d'un corps binaire (image) avec son `Content-Type`. */
export function apiPutBinary<T>(
  path: string,
  body: Blob,
  contentType: string,
  schema: ResponseSchema<T>,
): Promise<T> {
  return request(
    path,
    { method: 'PUT', headers: { 'content-type': contentType }, body },
    schema,
    UPLOAD_TIMEOUT_MS,
  );
}

/** DELETE dont la réponse JSON est lue (retrait d'image). */
export function apiDeleteJson<T>(path: string, schema: ResponseSchema<T>): Promise<T> {
  return request(path, { method: 'DELETE' }, schema);
}

/** URL publique d'une ressource de l'API (préfixe `/api`). */
export function apiUrl(path: string): string {
  return `/api${path}`;
}

function sendJson<T>(
  method: 'PUT' | 'PATCH',
  path: string,
  body: unknown,
  schema: ResponseSchema<T>,
): Promise<T> {
  return request(
    path,
    { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) },
    schema,
  );
}

/** PUT JSON relatif à `/api`, réponse validée par `schema`. */
export function apiPut<T>(path: string, body: unknown, schema: ResponseSchema<T>): Promise<T> {
  return sendJson('PUT', path, body, schema);
}

/** PATCH JSON relatif à `/api`, réponse validée par `schema`. */
export function apiPatch<T>(path: string, body: unknown, schema: ResponseSchema<T>): Promise<T> {
  return sendJson('PATCH', path, body, schema);
}

const noContent: ResponseSchema<void> = {
  safeParse: () => ({ success: true, data: undefined }),
};

/** DELETE relatif à `/api` ; la réponse (204, sans corps) n'est pas lue. */
export function apiDelete(path: string): Promise<void> {
  return request(path, { method: 'DELETE' }, noContent);
}
