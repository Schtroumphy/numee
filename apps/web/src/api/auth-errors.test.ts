import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiPost } from './client';
import { authErrorMessage } from './auth-errors';

afterEach(() => {
  vi.unstubAllGlobals();
});

const anySchema = { safeParse: (data: unknown) => ({ success: true as const, data }) };

/** Produit une vraie `ApiRequestError` en passant par `apiPost` (aucune dépendance au constructeur). */
async function failure(
  response: { status: number; body?: unknown; headers?: Record<string, string> } | 'network',
): Promise<unknown> {
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      response === 'network'
        ? Promise.reject(new TypeError('Failed to fetch'))
        : Promise.resolve(
            new Response(
              typeof response.body === 'string' ? response.body : JSON.stringify(response.body),
              {
                status: response.status,
                ...(response.headers ? { headers: response.headers } : {}),
              },
            ),
          ),
    ),
  );
  try {
    await apiPost('/auth/sign-in/email', {}, anySchema);
  } catch (error) {
    return error;
  }
  throw new Error('apiPost aurait dû échouer');
}

// Le contexte (connexion / inscription) ne change pas le message des codes testés ici.
const message = (error: unknown) => authErrorMessage(error, 'sign-in' as never);
const messageSignUp = (error: unknown) => authErrorMessage(error, 'sign-up' as never);

describe('CA6 · authErrorMessage : mapping par code', () => {
  it('401 invalid_credentials', async () => {
    const e = await failure({
      status: 401,
      body: { error: 'invalid_credentials', message: 'E-mail ou mot de passe incorrect.' },
    });
    expect(message(e)).toBe('E-mail ou mot de passe incorrect.');
  });

  it('422 sign_up_refused', async () => {
    const e = await failure({
      status: 422,
      body: { error: 'sign_up_refused', message: 'x' },
    });
    expect(messageSignUp(e)).toBe('Impossible de créer le compte avec ces informations.');
  });

  it('400 validation_error', async () => {
    const e = await failure({
      status: 400,
      body: {
        error: 'validation_error',
        message: 'Données invalides.',
        details: [{ path: 'email', message: 'x' }],
      },
    });
    expect(message(e)).toBe('Données invalides.');
  });

  it('429 sans Retry-After : message générique exact', async () => {
    const e = await failure({
      status: 429,
      body: { error: 'too_many_requests', message: 'x' },
    });
    expect(message(e)).toBe('Trop de tentatives. Réessayez dans quelques instants.');
  });

  it('429 avec Retry-After en secondes : message de base + délai', async () => {
    const e = await failure({
      status: 429,
      body: { error: 'too_many_requests', message: 'x' },
      headers: { 'Retry-After': '42' },
    });
    const text = message(e);
    expect(text).toContain('Trop de tentatives.');
    expect(text).toContain('42');
  });

  it('429 avec Retry-After invalide : retombe sur le message générique', async () => {
    const e = await failure({
      status: 429,
      body: { error: 'too_many_requests', message: 'x' },
      headers: { 'Retry-After': 'bientôt' },
    });
    expect(message(e)).toBe('Trop de tentatives. Réessayez dans quelques instants.');
  });

  it('500 internal_error', async () => {
    const e = await failure({ status: 500, body: { error: 'internal_error', message: 'boom' } });
    expect(message(e)).toBe('Une erreur est survenue.');
  });

  it('503 sans corps JSON', async () => {
    const e = await failure({ status: 503, body: '<html>Bad gateway</html>' });
    expect(message(e)).toBe('Une erreur est survenue.');
  });

  it('réseau indisponible', async () => {
    expect(message(await failure('network'))).toBe('Une erreur est survenue.');
  });

  it('erreur inconnue (pas une erreur d’API)', () => {
    expect(message(new Error('x'))).toBe('Une erreur est survenue.');
    expect(message('chaîne')).toBe('Une erreur est survenue.');
    expect(message(undefined)).toBe('Une erreur est survenue.');
  });

  it('le code prime sur le texte du corps : message stable, aucun détail technique', async () => {
    const e = await failure({
      status: 401,
      body: {
        error: 'invalid_credentials',
        message: 'Aucun compte pour jean@x.fr (SQLSTATE 42P01)',
      },
    });
    const text = message(e);
    expect(text).toBe('E-mail ou mot de passe incorrect.');
    expect(text).not.toMatch(/SQLSTATE|jean@x\.fr|Aucun compte/);
  });

  it('aucun message ne distingue compte inexistant et mot de passe faux', async () => {
    const unknownAccount = await failure({
      status: 401,
      body: { error: 'invalid_credentials', message: 'Compte inexistant' },
    });
    const wrongPassword = await failure({
      status: 401,
      body: { error: 'invalid_credentials', message: 'Mot de passe faux' },
    });
    expect(message(unknownAccount)).toBe(message(wrongPassword));
  });
});
