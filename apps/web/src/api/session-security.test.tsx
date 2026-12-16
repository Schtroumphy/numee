import { screen, waitFor, renderHook, act } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiError, renderAuthApp, USER } from '../test/auth-harness';
import { useSession, useSignOut } from './auth';
import { apiGet } from './client';
import { createQueryClient } from './query-client';

afterEach(() => {
  vi.unstubAllGlobals();
});

const anything = { safeParse: (data: unknown) => ({ success: true as const, data }) };
const fetchBusiness = (client: ReturnType<typeof createQueryClient>) =>
  client.fetchQuery({ queryKey: ['metier'], queryFn: () => apiGet('/donnees-metier', anything) });

describe('isolation : le cache ne survit pas à un changement de compte', () => {
  it('connexion de B : le cache privé de A disparaît', async () => {
    const { client, user } = renderAuthApp('/connexion', { session: null });
    client.setQueryData(['donnees-privees-test'], { secret: 'compte A' });
    await user.type(await screen.findByLabelText('E-mail'), 'b@example.com');
    await user.type(screen.getByLabelText('Mot de passe'), 'motdepasse-solide');
    await user.click(screen.getByRole('button', { name: 'Se connecter' }));
    await screen.findByRole('heading', { level: 1, name: /Aujourd/ });
    expect(client.getQueryData(['donnees-privees-test'])).toBeUndefined();
    expect(client.getQueryData(['session'])).toBeTruthy();
  });

  it('inscription de B : le cache privé de A disparaît', async () => {
    const { client, user } = renderAuthApp('/inscription', { session: null });
    client.setQueryData(['donnees-privees-test'], { secret: 'compte A' });
    await user.type(await screen.findByLabelText('E-mail'), 'b@example.com');
    await user.type(screen.getByLabelText('Mot de passe'), 'motdepasse-solide');
    await user.click(screen.getByRole('button', { name: /^Créer/ }));
    await screen.findByRole('heading', { level: 1, name: /Aujourd/ });
    expect(client.getQueryData(['donnees-privees-test'])).toBeUndefined();
  });
});

describe('401 hors /auth/* : la session expirée redirige vers la connexion', () => {
  it('requête métier en 401 : redirection vers /connexion?retour=…', async () => {
    const { client, router } = renderAuthApp('/mois', {
      business: apiError(401, 'unauthorized', 'Non connecté.'),
    });
    await screen.findByRole('heading', { level: 1, name: 'Mois' });
    await expect(fetchBusiness(client)).rejects.toThrow();
    await waitFor(() => expect(router.state.location.pathname).toBe('/connexion'));
    expect(router.state.location.search).toBe(`?retour=${encodeURIComponent('/mois')}`);
    expect(client.getQueryData(['session'])).toBeNull();
  });

  it('un 401 de /auth/get-session ne boucle pas et un 500 métier ne touche pas la session', async () => {
    const { client, calls } = renderAuthApp('/mois', {
      business: apiError(500, 'internal_error', 'boom'),
    });
    await screen.findByRole('heading', { level: 1, name: 'Mois' });
    await expect(fetchBusiness(client)).rejects.toThrow();
    expect(client.getQueryData(['session'])).toBeTruthy();
    expect(calls('/auth/get-session')).toHaveLength(1);
  });
});

describe('déconnexion avec session déjà expirée', () => {
  it('401 sur sign-out : succès (purge, session nulle, redirection), sans alerte', async () => {
    const { client, user, router } = renderAuthApp('/mois', {
      signOut: apiError(401, 'unauthorized', 'Non connecté.'),
    });
    await screen.findByRole('heading', { level: 1, name: 'Mois' });
    client.setQueryData(['donnees-privees-test'], { secret: 'x' });
    await user.click(screen.getByRole('button', { name: 'Se déconnecter' }));
    await screen.findByRole('heading', { level: 1, name: /Connexion/ });
    expect(router.state.location.pathname).toBe('/connexion');
    expect(client.getQueryData(['donnees-privees-test'])).toBeUndefined();
    expect(client.getQueryData(['session'])).toBeNull();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('un observateur de session voit null sans dépendre de la navigation de l’appelant', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: string) =>
        Promise.resolve(
          new Response(
            JSON.stringify(input.endsWith('/auth/sign-out') ? { success: true } : { user: USER }),
            {
              status: 200,
            },
          ),
        ),
      ),
    );
    const client = createQueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => ({ session: useSession(), out: useSignOut() }), {
      wrapper,
    });
    await waitFor(() => expect(result.current.session.data?.user.id).toBe(USER.id));
    client.setQueryData(['donnees-privees-test'], { secret: 'x' });
    await act(async () => {
      await result.current.out.mutateAsync();
    });
    await waitFor(() => expect(result.current.session.data).toBeNull());
    expect(client.getQueryData(['donnees-privees-test'])).toBeUndefined();
  });
});

describe('erreur ambiguë après connexion', () => {
  it('réponse illisible alors que le cookie est posé : la session est relue', async () => {
    const { state, user, router, calls } = renderAuthApp('/connexion', {
      session: null,
      signIn: { status: 200, body: { inattendu: true } },
    });
    await user.type(await screen.findByLabelText('E-mail'), 'b@example.com');
    await user.type(screen.getByLabelText('Mot de passe'), 'motdepasse-solide');
    state.session = USER; // le serveur a bien ouvert la session
    await user.click(screen.getByRole('button', { name: 'Se connecter' }));
    await waitFor(() => expect(router.state.location.pathname).not.toBe('/connexion'));
    expect(calls('/auth/get-session').length).toBeGreaterThanOrEqual(2);
  });
});
