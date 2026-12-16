import { vi, type Mock } from 'vitest';
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SessionUserOutput } from '@numee/shared';
import { appRoutes } from '../app/router';

/** Utilisatrice par défaut des tests : session valide pour les pages protégées. */
export const TEST_USER: SessionUserOutput = {
  id: 'user-test',
  email: 'prysca@example.com',
  name: 'Prysca',
};

/** Réponse simulée : statut, corps JSON, en-têtes ; ou `'network'` pour un échec réseau. */
export type MockReply =
  'network' | { status?: number; body?: unknown; headers?: Record<string, string> };

export interface MockApiOptions {
  /** Session renvoyée par `GET /api/auth/get-session` : utilisatrice (défaut) ou `null` (déconnectée). */
  session?: SessionUserOutput | null;
  /** Remplace entièrement la réponse de get-session (erreur 500, réseau, etc.). */
  sessionReply?: MockReply;
  health?: MockReply;
  signIn?: MockReply;
  signUp?: MockReply;
  signOut?: MockReply;
}

function toResponse(reply: MockReply): Promise<Response> {
  if (reply === 'network') return Promise.reject(new TypeError('Failed to fetch'));
  const { status = 200, body = {}, headers = {} } = reply;
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json', ...headers },
    }),
  );
}

/**
 * `fetch` factice routé par adresse et méthode (aucun réseau) : santé OK, session valide,
 * connexion/inscription/déconnexion réussies par défaut. Chaque route est surchargeable.
 */
export function mockApiFetch(options: MockApiOptions = {}): Mock<typeof fetch> {
  const user = options.session === undefined ? TEST_USER : options.session;
  const sessionReply: MockReply = options.sessionReply ?? {
    body: user === null ? null : { user },
  };
  const authReply: MockReply = { body: { user: user ?? TEST_USER } };
  const fn = vi.fn<typeof fetch>((input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const method = (init?.method ?? 'GET').toUpperCase();
    const route = `${method} ${url.split('?')[0]}`;
    switch (route) {
      case 'GET /api/health':
        return toResponse(options.health ?? { body: { status: 'ok', database: 'up' } });
      case 'GET /api/auth/get-session':
        return toResponse(sessionReply);
      case 'POST /api/auth/sign-in/email':
        return toResponse(options.signIn ?? authReply);
      case 'POST /api/auth/sign-up/email':
        return toResponse(options.signUp ?? authReply);
      case 'POST /api/auth/sign-out':
        return toResponse(options.signOut ?? { body: { success: true } });
      default:
        return toResponse({
          status: 404,
          body: { error: 'not_found', message: 'Ressource introuvable.' },
        });
    }
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

export interface RenderAppOptions extends MockApiOptions {
  /** `false` : n'installe pas `mockApiFetch` (le test a déjà posé son propre `fetch`). */
  installFetch?: boolean;
}

/** Rend l'application complète sur une adresse donnée (routeur mémoire, API simulée, session valide par défaut). */
export function renderApp(path = '/', options: RenderAppOptions = {}) {
  const { installFetch = true, ...api } = options;
  const fetchMock = installFetch ? mockApiFetch(api) : undefined;
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // Session valide pré-chargée : les pages protégées s'affichent sans attendre get-session
  // (la garde reste exercée ; staleTime évite tout rechargement).
  const session = api.session === undefined ? TEST_USER : api.session;
  if (session && !api.sessionReply) client.setQueryData(['session'], { user: session });
  const utils = render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, client, fetchMock, ...utils };
}

/** Compat : `fetch` factice où seule la santé est paramétrable (session valide). */
export function mockHealthFetch(status = 200, body: unknown = { status: 'ok', database: 'up' }) {
  return mockApiFetch({ health: { status, body } });
}
