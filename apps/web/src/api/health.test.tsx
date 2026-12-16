import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useHealth } from './health';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function stubFetch(status: number, body: unknown, raw = false) {
  const fn = vi.fn(() =>
    Promise.resolve(
      new Response(raw ? (body as string) : JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      }),
    ),
  );
  vi.stubGlobal('fetch', fn);
  return fn;
}

afterEach(() => vi.unstubAllGlobals());

describe('useHealth', () => {
  it('200 : retourne la réponse validée et appelle /api/health en même origine', async () => {
    const fetchMock = stubFetch(200, { status: 'ok', database: 'up' });
    const { result } = renderHook(() => useHealth(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ status: 'ok', database: 'up' });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit | undefined];
    expect(String(url)).toBe('/api/health');
    expect(init?.credentials).toBe('same-origin');
  });

  it('503 : passe en erreur avec un message français non vide', async () => {
    stubFetch(503, { status: 'error', database: 'down' });
    const { result } = renderHook(() => useHealth(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.message.trim().length).toBeGreaterThan(0);
  });

  it('réponse invalide (schéma Zod) : erreur, pas de données', async () => {
    stubFetch(200, { status: 'ok' });
    const { result } = renderHook(() => useHealth(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
  });

  it('corps non JSON : erreur', async () => {
    stubFetch(200, '<html>', true);
    const { result } = renderHook(() => useHealth(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });

  it('réseau en échec : erreur', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
    );
    const { result } = renderHook(() => useHealth(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});

describe('apiGet : délai maximal', () => {
  it('transmet un signal d’annulation et échoue en erreur réseau sur expiration', async () => {
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      return Promise.reject(new DOMException('timeout', 'TimeoutError'));
    });
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useHealth(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(fetchMock).toHaveBeenCalled();
    expect(result.current.error?.message.trim().length).toBeGreaterThan(0);
  });
});
