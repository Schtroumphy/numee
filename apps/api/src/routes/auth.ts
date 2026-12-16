import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { ApiError } from '@numee/shared';
import { sessionUserSchema, signInSchema, signUpSchema } from '@numee/shared';
import type { z } from 'zod';
import type { Auth } from '../auth/auth.js';
import { resolveClientIp, type ProxyMatcher } from '../client-ip.js';
import { HttpError, NotFoundError } from '../errors.js';
import { ERROR_CODES, MESSAGES } from '../messages.js';
import { RequestValidationError } from '../zod.js';

const SIGN_UP_PATH = '/auth/sign-up/email';
const SIGN_IN_PATH = '/auth/sign-in/email';

const SIGN_OUT_PATH = '/auth/sign-out';
const GET_SESSION_PATH = '/auth/get-session';

/** Liste blanche des routes exposées (ADR 0007 §4) : tout le reste répond 404. */
const ALLOWED_ROUTES = new Set([
  `POST ${SIGN_UP_PATH}`,
  `POST ${SIGN_IN_PATH}`,
  `POST ${SIGN_OUT_PATH}`,
  `GET ${GET_SESSION_PATH}`,
]);

/** En-têtes de réponse que Fastify recalcule ou que nous traitons à part. */
const SKIPPED_RESPONSE_HEADERS = new Set([
  'set-cookie',
  'content-length',
  'transfer-encoding',
  'content-encoding',
  'connection',
  'keep-alive',
  'x-retry-after',
]);
/** En-têtes de requête recalculés par `Request`. */
const SKIPPED_REQUEST_HEADERS = new Set(['content-length', 'transfer-encoding', 'connection']);

/** Table `code Better Auth -> erreur API française` (aucun texte anglais ne sort de l'API). */
const BETTER_AUTH_ERRORS: Record<string, { error: string; message: string }> = {
  INVALID_EMAIL_OR_PASSWORD: {
    error: ERROR_CODES.invalidCredentials,
    message: MESSAGES.invalidCredentials,
  },
  USER_ALREADY_EXISTS: { error: ERROR_CODES.signUpRefused, message: MESSAGES.signUpRefused },
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: {
    error: ERROR_CODES.signUpRefused,
    message: MESSAGES.signUpRefused,
  },
  FAILED_TO_CREATE_USER: { error: ERROR_CODES.signUpRefused, message: MESSAGES.signUpRefused },
  INVALID_ORIGIN: { error: ERROR_CODES.forbidden, message: MESSAGES.forbiddenOrigin },
  MISSING_OR_NULL_ORIGIN: { error: ERROR_CODES.forbidden, message: MESSAGES.forbiddenOrigin },
  INVALID_CALLBACK_URL: { error: ERROR_CODES.forbidden, message: MESSAGES.forbiddenOrigin },
  INVALID_REDIRECT_URL: { error: ERROR_CODES.forbidden, message: MESSAGES.forbiddenOrigin },
  INVALID_EMAIL: { error: ERROR_CODES.validation, message: MESSAGES.invalidData },
  INVALID_PASSWORD: { error: ERROR_CODES.validation, message: MESSAGES.invalidData },
  PASSWORD_TOO_SHORT: { error: ERROR_CODES.validation, message: MESSAGES.invalidData },
  PASSWORD_TOO_LONG: { error: ERROR_CODES.validation, message: MESSAGES.invalidData },
  VALIDATION_ERROR: { error: ERROR_CODES.validation, message: MESSAGES.invalidData },
};

/** Codes Better Auth déclarés dans la table (pour le test d'exhaustivité). */
export const MAPPED_AUTH_ERROR_CODES = Object.keys(BETTER_AUTH_ERRORS);

function validate<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) throw new RequestValidationError(result.error.issues);
  return result.data;
}

/** Valide le corps des routes d'e-mail avant de déléguer ; renvoie le corps normalisé à transmettre. */
function normalizeBody(path: string, raw: Buffer): string | undefined {
  if (path !== SIGN_UP_PATH && path !== SIGN_IN_PATH) {
    return raw.length > 0 ? raw.toString('utf8') : undefined;
  }
  let data: unknown;
  try {
    data = JSON.parse(raw.toString('utf8'));
  } catch {
    throw new HttpError(400, ERROR_CODES.validation, MESSAGES.invalidData);
  }
  if (path === SIGN_IN_PATH) return JSON.stringify(validate(signInSchema, data));
  const input = validate(signUpSchema, data);
  // Better Auth exige un nom : repli sur la partie locale de l'e-mail.
  const name = input.name || input.email.split('@')[0] || input.email;
  return JSON.stringify({ email: input.email, password: input.password, name });
}

/**
 * En-têtes transmis à Better Auth. `X-Real-IP` est réécrit avec l'IP calculée ici (jamais la valeur
 * brute du client) et `X-Forwarded-For` retiré : la limitation de débit n'est pas contournable.
 */
function toRequestHeaders(request: FastifyRequest, clientIp: string): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries(request.headers)) {
    if (value === undefined || SKIPPED_REQUEST_HEADERS.has(name)) continue;
    if (name === 'x-real-ip' || name === 'x-forwarded-for') continue;
    if (Array.isArray(value)) for (const item of value) headers.append(name, item);
    else headers.set(name, value);
  }
  headers.set('x-real-ip', clientIp);
  return headers;
}

/** Ne laisse sortir que l'utilisateur public (id, e-mail, nom) : jamais jeton, IP ni user-agent. */
function publicUser(value: unknown): z.infer<typeof sessionUserSchema> | undefined {
  const parsed = sessionUserSchema.safeParse(value);
  if (!parsed.success) return undefined;
  const { id, email, name } = parsed.data;
  return { id, email, ...(name === undefined ? {} : { name }) };
}

function successBody(path: string, text: string): string {
  if (path === SIGN_OUT_PATH) return JSON.stringify({ success: true });
  let data: unknown = null;
  try {
    data = text === '' ? null : JSON.parse(text);
  } catch {
    // corps non JSON : traité comme absent
  }
  const user =
    data && typeof data === 'object' ? publicUser((data as { user?: unknown }).user) : undefined;
  if (path === GET_SESSION_PATH && !user) return 'null';
  return JSON.stringify({ user });
}

function errorBody(
  request: FastifyRequest,
  response: Response,
  text: string,
): { status: number; body: ApiError; retryAfter?: string } {
  const status = response.status;
  if (status === 429) {
    const retryAfter = response.headers.get('x-retry-after') ?? response.headers.get('retry-after');
    return {
      status,
      body: { error: ERROR_CODES.tooManyRequests, message: MESSAGES.tooManyAttempts },
      ...(retryAfter ? { retryAfter } : {}),
    };
  }
  let code: string | undefined;
  try {
    const parsed = JSON.parse(text) as { code?: unknown };
    if (typeof parsed.code === 'string') code = parsed.code;
  } catch {
    // corps non JSON : repli par statut
  }
  const mapped = code ? BETTER_AUTH_ERRORS[code] : undefined;
  if (mapped) return { status, body: mapped };
  request.log.warn({ code, status }, "Erreur d'authentification non répertoriée");
  if (status === 401) {
    return {
      status,
      body: { error: ERROR_CODES.unauthenticated, message: MESSAGES.unauthenticated },
    };
  }
  if (status === 403) {
    return { status, body: { error: ERROR_CODES.forbidden, message: MESSAGES.forbiddenOrigin } };
  }
  if (status >= 500) {
    return { status, body: { error: ERROR_CODES.internal, message: MESSAGES.internal } };
  }
  return { status, body: { error: ERROR_CODES.validation, message: MESSAGES.invalidRequest } };
}

/**
 * Monte `/auth/*` (Better Auth) dans un plugin encapsulé : le parseur de corps brut ne concerne
 * que ce sous-arbre (ADR 0007 §4). Les erreurs sont normalisées au format de l'API (ADR 0005).
 */
export function registerAuthRoutes(
  app: FastifyInstance,
  auth: Auth,
  baseUrl: string,
  isTrustedProxy: ProxyMatcher,
): void {
  void app.register((scope, _options, done) => {
    scope.removeAllContentTypeParsers();
    scope.addContentTypeParser('*', { parseAs: 'buffer' }, (_request, body, next) => {
      next(null, body);
    });

    scope.route({
      method: ['GET', 'POST'],
      url: '/auth/*',
      handler: async (request: FastifyRequest, reply: FastifyReply) => {
        const path = request.url.split('?')[0] ?? request.url;
        if (!ALLOWED_ROUTES.has(`${request.method} ${path}`)) throw new NotFoundError();
        const clientIp = resolveClientIp(
          request.raw.socket.remoteAddress,
          request.headers['x-real-ip'],
          isTrustedProxy,
        );
        const raw = Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0);
        const body = request.method === 'GET' ? undefined : normalizeBody(path, raw);
        const webRequest = new Request(new URL(request.url, baseUrl), {
          method: request.method,
          headers: toRequestHeaders(request, clientIp),
          ...(body === undefined ? {} : { body }),
        });
        const response = await auth.handler(webRequest);
        const text = await response.text();

        if (response.status >= 400) {
          const { status, body: payload, retryAfter } = errorBody(request, response, text);
          if (retryAfter) void reply.header('retry-after', retryAfter);
          return reply.code(status).send(payload);
        }

        for (const [name, value] of response.headers) {
          if (!SKIPPED_RESPONSE_HEADERS.has(name)) void reply.header(name, value);
        }
        const cookies = response.headers.getSetCookie();
        if (cookies.length > 0) void reply.header('set-cookie', cookies);
        return reply.code(response.status).send(successBody(path, text));
      },
    });
    done();
  });
}
