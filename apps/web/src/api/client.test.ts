import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiRequestError, apiDelete, apiPatch, apiPost, apiPut } from './client';

afterEach(() => {
  vi.unstubAllGlobals();
});

const okSchema = {
  safeParse: (data: unknown) =>
    typeof data === 'object' && data !== null && 'success' in data
      ? { success: true as const, data: data as { success: boolean } }
      : { success: false as const },
};

function stub(response: Response | Error) {
  const fn = vi.fn(() =>
    response instanceof Error ? Promise.reject(response) : Promise.resolve(response),
  );
  vi.stubGlobal('fetch', fn);
  return fn;
}

function json(status: number, body: unknown, headers?: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

async function catchError(promise: Promise<unknown>): Promise<ApiRequestError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ApiRequestError);
    return error as ApiRequestError;
  }
  throw new Error('promesse attendue en échec');
}

describe('CA3/CA4 · apiPost', () => {
  it('envoie un POST JSON same-origin sous /api et valide la réponse', async () => {
    const fetchMock = stub(json(200, { success: true }));
    const result = await apiPost('/auth/sign-out', { a: 1 }, okSchema);
    expect(result).toEqual({ success: true });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/auth/sign-out');
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('same-origin');
    expect(init.body).toBe(JSON.stringify({ a: 1 }));
    expect(new Headers(init.headers).get('content-type')).toMatch(/application\/json/);
  });

  it('réponse hors schéma : erreur d’API avec statut', async () => {
    stub(json(200, { autre: 1 }));
    const error = await catchError(apiPost('/x', {}, okSchema));
    expect(error.status).toBe(200);
  });
});

describe('CA6 · métadonnées d’erreur', () => {
  it('expose status et code (champ error de ApiError)', async () => {
    stub(json(401, { error: 'invalid_credentials', message: 'M' }));
    const error = await catchError(apiPost('/x', {}, okSchema));
    expect(error.status).toBe(401);
    expect(error.code).toBe('invalid_credentials');
  });

  it('422 sign_up_refused', async () => {
    stub(json(422, { error: 'sign_up_refused', message: 'M' }));
    const error = await catchError(apiPost('/x', {}, okSchema));
    expect([error.status, error.code]).toEqual([422, 'sign_up_refused']);
  });

  it('429 : Retry-After en secondes', async () => {
    stub(json(429, { error: 'too_many_requests', message: 'M' }, { 'Retry-After': '30' }));
    const error = await catchError(apiPost('/x', {}, okSchema));
    expect(error.status).toBe(429);
    expect(error.retryAfterSeconds).toBe(30);
  });

  it('429 : Retry-After en date HTTP (futur proche)', async () => {
    const date = new Date(Date.now() + 60_000).toUTCString();
    stub(json(429, { error: 'too_many_requests', message: 'M' }, { 'Retry-After': date }));
    const error = await catchError(apiPost('/x', {}, okSchema));
    expect(error.retryAfterSeconds).toBeGreaterThan(0);
    expect(error.retryAfterSeconds).toBeLessThanOrEqual(61);
  });

  it.each([
    ['absent', undefined],
    ['invalide', 'bientôt'],
    ['vide', ''],
  ])('429 : Retry-After %s → null', async (_label, header) => {
    stub(
      json(
        429,
        { error: 'too_many_requests', message: 'M' },
        header === undefined ? undefined : { 'Retry-After': header },
      ),
    );
    const error = await catchError(apiPost('/x', {}, okSchema));
    expect(error.retryAfterSeconds ?? null).toBeNull();
  });

  it('corps non JSON : statut conservé, pas de code', async () => {
    stub(new Response('<html>oops</html>', { status: 502 }));
    const error = await catchError(apiPost('/x', {}, okSchema));
    expect(error.status).toBe(502);
    expect(error.code ?? null).toBeNull();
  });

  it('réseau indisponible : statut null', async () => {
    stub(new TypeError('Failed to fetch'));
    const error = await catchError(apiPost('/x', {}, okSchema));
    expect(error.status).toBeNull();
  });
});

describe('apiPut, apiPatch et apiDelete', () => {
  it('PUT et PATCH envoient du JSON avec la bonne méthode', async () => {
    const put = stub(json(200, { success: true }));
    await apiPut('/x', { a: 1 }, okSchema);
    const putCall = put.mock.calls[0] as unknown as [string, RequestInit];
    expect(putCall[0]).toBe('/api/x');
    expect(putCall[1]).toMatchObject({ method: 'PUT', body: '{"a":1}' });
    const patch = stub(json(200, { success: true }));
    await apiPatch('/y', { b: 2 }, okSchema);
    const patchCall = patch.mock.calls[0] as unknown as [string, RequestInit];
    expect(patchCall[1]).toMatchObject({ method: 'PATCH', body: '{"b":2}' });
  });

  it('DELETE accepte une réponse 204 sans corps', async () => {
    const fetchMock = stub(new Response(null, { status: 204 }));
    await expect(apiDelete('/z')).resolves.toBeUndefined();
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    expect(calls[0]?.[1]).toMatchObject({ method: 'DELETE' });
  });

  it("DELETE remonte l'erreur de l'API (409)", async () => {
    stub(json(409, { error: 'life_domain_in_use', message: 'Domaine utilisé.' }));
    const error = await catchError(apiDelete('/z'));
    expect(error).toMatchObject({ status: 409, code: 'life_domain_in_use' });
  });
});
