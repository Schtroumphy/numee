import { vi } from 'vitest';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { createQueryClient } from '../api/query-client';
import { appRoutes } from '../app/router';

/** Harnais de tests d'authentification (rgv.9) : routeur réel + `fetch` factice routé par URL. */

export interface FakeUser {
  id: string;
  email: string;
  name: string | null;
}

export const USER: FakeUser = { id: 'u1', email: 'prysca@example.com', name: 'Prysca' };

export interface ReplySpec {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
}
export type Reply = ReplySpec | 'network';
export type MaybeAsyncReply = Reply | Promise<Reply>;

export function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

/** Réponse d'erreur au format `ApiError` de l'API. */
export function apiError(
  status: number,
  error: string,
  message: string,
  headers?: Record<string, string>,
): ReplySpec {
  return { status, body: { error, message }, ...(headers ? { headers } : {}) };
}

export interface HarnessOptions {
  /** Session initiale : `null` = non connectée. Par défaut : connectée. */
  session?: FakeUser | null;
  getSession?: MaybeAsyncReply;
  signIn?: MaybeAsyncReply;
  signUp?: MaybeAsyncReply;
  signOut?: MaybeAsyncReply;
  /** Réponse de `GET /api/donnees-metier` (route métier factice). */
  business?: MaybeAsyncReply;
}

export interface RecordedCall {
  url: string;
  method: string;
  body: unknown;
  init: RequestInit | undefined;
}

function toResponse(reply: ReplySpec): Response {
  return new Response(JSON.stringify(reply.body ?? null), {
    status: reply.status ?? 200,
    headers: { 'content-type': 'application/json', ...reply.headers },
  });
}

export function renderAuthApp(path: string, options: HarnessOptions = {}) {
  const state: {
    session: FakeUser | null;
    getSession: MaybeAsyncReply | undefined;
    signIn: MaybeAsyncReply | undefined;
    signUp: MaybeAsyncReply | undefined;
    signOut: MaybeAsyncReply | undefined;
    business: MaybeAsyncReply | undefined;
  } = {
    session: options.session === undefined ? USER : options.session,
    getSession: options.getSession,
    signIn: options.signIn,
    signUp: options.signUp,
    signOut: options.signOut,
    business: options.business,
  };
  const recorded: RecordedCall[] = [];

  async function answer(override: MaybeAsyncReply | undefined, fallback: ReplySpec) {
    const reply = override === undefined ? fallback : await override;
    if (reply === 'network') throw new TypeError('Failed to fetch');
    return reply;
  }

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const method = (init?.method ?? 'GET').toUpperCase();
    let body: unknown;
    if (typeof init?.body === 'string') {
      try {
        body = JSON.parse(init.body);
      } catch {
        body = init.body;
      }
    }
    recorded.push({ url, method, body, init });

    if (url.endsWith('/api/health')) return toResponse({ body: { status: 'ok', database: 'up' } });
    if (url.endsWith('/api/donnees-metier')) {
      return toResponse(await answer(state.business, { body: { ok: true } }));
    }
    if (url.endsWith('/api/auth/get-session')) {
      return toResponse(
        await answer(state.getSession, { body: state.session ? { user: state.session } : null }),
      );
    }
    if (url.endsWith('/api/auth/sign-in/email') || url.endsWith('/api/auth/sign-up/email')) {
      const override = url.includes('sign-in') ? state.signIn : state.signUp;
      const reply = await answer(override, { body: { user: USER } });
      const user = (reply.body as { user?: FakeUser } | null | undefined)?.user;
      if ((reply.status ?? 200) < 400 && user) state.session = user;
      return toResponse(reply);
    }
    if (url.endsWith('/api/auth/sign-out')) {
      const reply = await answer(state.signOut, { body: { success: true } });
      if ((reply.status ?? 200) < 400) state.session = null;
      return toResponse(reply);
    }
    return toResponse({ status: 404, body: { error: 'not_found', message: 'Introuvable.' } });
  });
  vi.stubGlobal('fetch', fetchMock);

  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  const client = createQueryClient({ defaultOptions: { queries: { retry: false } } });
  const user = userEvent.setup();
  const utils = render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );

  /** Appels enregistrés dont l'URL se termine par `suffix` (ex. `/auth/sign-in/email`). */
  const calls = (suffix: string) => recorded.filter((c) => c.url.endsWith(`/api${suffix}`));

  return { router, client, user, state, fetchMock, calls, ...utils };
}
