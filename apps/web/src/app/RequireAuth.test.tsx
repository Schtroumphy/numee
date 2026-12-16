import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiError, deferred, renderAuthApp, USER, type Reply } from '../test/auth-harness';

const NETWORK_FAILURE: Reply = 'network';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('CA1 · garde de routes (RequireAuth)', () => {
  it('sans session, /mois redirige vers /connexion en conservant la page demandée', async () => {
    const { router } = renderAuthApp('/mois', { session: null });
    expect(await screen.findByRole('heading', { level: 1, name: /Connexion/ })).toBeVisible();
    expect(router.state.location.pathname).toBe('/connexion');
    expect(new URLSearchParams(router.state.location.search).get('retour')).toBe('/mois');
    expect(router.state.location.search).toBe('?retour=%2Fmois');
  });

  it('conserve aussi la recherche de la page demandée', async () => {
    const { router } = renderAuthApp('/mois?vue=liste', { session: null });
    await screen.findByRole('heading', { level: 1, name: /Connexion/ });
    expect(new URLSearchParams(router.state.location.search).get('retour')).toBe('/mois?vue=liste');
  });

  it.each(['/aujourdhui', '/semaine', '/mois', '/annee', '/suivi', '/'])(
    'sans session, %s est protégée',
    async (path) => {
      const { router } = renderAuthApp(path, { session: null });
      await screen.findByRole('heading', { level: 1, name: /Connexion/ });
      expect(router.state.location.pathname).toBe('/connexion');
      expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    },
  );

  it('la page « introuvable » est aussi protégée (carte des routes non révélée)', async () => {
    const { router } = renderAuthApp('/n-importe-quoi', { session: null });
    await screen.findByRole('heading', { level: 1, name: /Connexion/ });
    expect(router.state.location.pathname).toBe('/connexion');
  });

  it('aucun contenu protégé ni appel métier n’est rendu avant la redirection', async () => {
    const { calls } = renderAuthApp('/mois', { session: null });
    await screen.findByRole('heading', { level: 1, name: /Connexion/ });
    expect(screen.queryByRole('heading', { level: 1, name: 'Mois' })).not.toBeInTheDocument();
    expect(calls('/health')).toHaveLength(0);
  });

  it('pendant la vérification : « Chargement… » (role=status), sans page protégée ni formulaire', async () => {
    const pending = deferred<Reply>();
    const { router } = renderAuthApp('/mois', { session: null, getSession: pending.promise });
    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent('Chargement…');
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('E-mail')).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/mois');

    pending.resolve({ body: null });
    expect(await screen.findByRole('heading', { level: 1, name: /Connexion/ })).toBeVisible();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('pendant la vérification, avec une session valide : pas de flash de la page de connexion', async () => {
    const pending = deferred<Reply>();
    const { router } = renderAuthApp('/mois', { getSession: pending.promise });
    const visited: string[] = [];
    router.subscribe((s) => visited.push(s.location.pathname));
    expect(await screen.findByRole('status')).toHaveTextContent('Chargement…');
    pending.resolve({ body: { user: USER } });
    expect(await screen.findByRole('heading', { level: 1, name: 'Mois' })).toBeVisible();
    expect(visited).not.toContain('/connexion');
    expect(screen.queryByLabelText('E-mail')).not.toBeInTheDocument();
  });

  it('rechargement sur une route protégée avec session valide : la page s’affiche sans passer par la connexion', async () => {
    const { router } = renderAuthApp('/semaine');
    const visited: string[] = [];
    router.subscribe((s) => visited.push(s.location.pathname));
    expect(await screen.findByRole('heading', { level: 1, name: 'Semaine' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/semaine');
    expect(visited).not.toContain('/connexion');
    expect(screen.getByRole('navigation')).toBeVisible();
  });

  it.each([
    ['réseau indisponible', NETWORK_FAILURE],
    ['erreur serveur 500', apiError(500, 'internal_error', 'boom')],
    ['indisponible 503', { status: 503, body: 'Service Unavailable' }],
  ])('%s : message + « Réessayer », jamais de redirection', async (_label, failure) => {
    const { router, state, user } = renderAuthApp('/mois', { getSession: failure });
    const alert = await screen.findByRole('alert');
    expect(alert).toBeVisible();
    const retry = screen.getByRole('button', { name: 'Réessayer' });
    expect(router.state.location.pathname).toBe('/mois');
    expect(screen.queryByLabelText('E-mail')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'Mois' })).not.toBeInTheDocument();

    state.getSession = undefined;
    await user.click(retry);
    expect(await screen.findByRole('heading', { level: 1, name: 'Mois' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/mois');
  });

  it('« Réessayer » est atteignable et activable au clavier', async () => {
    const { state, user } = renderAuthApp('/mois', { getSession: 'network' });
    const retry = await screen.findByRole('button', { name: 'Réessayer' });
    state.getSession = undefined;
    retry.focus();
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('heading', { level: 1, name: 'Mois' })).toBeVisible();
  });
});

describe('CA2 · RedirectIfAuthenticated', () => {
  it.each(['/connexion', '/inscription'])(
    '%s avec session : redirection vers l’accueil Aujourd’hui',
    async (path) => {
      const { router } = renderAuthApp(path);
      expect(await screen.findByRole('heading', { level: 1, name: /Aujourd.hui/ })).toBeVisible();
      expect(router.state.location.pathname).toBe('/aujourdhui');
    },
  );

  it('avec une cible de retour interne valide : redirection vers cette cible', async () => {
    const { router } = renderAuthApp('/connexion?retour=%2Fsemaine');
    expect(await screen.findByRole('heading', { level: 1, name: 'Semaine' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/semaine');
  });

  it.each([['//evil.com'], ['https://autre.site'], ['javascript:alert(1)'], ['/\\evil.com']])(
    'cible de retour hostile %s : accueil',
    async (retour) => {
      const { router } = renderAuthApp(`/connexion?retour=${encodeURIComponent(retour)}`);
      expect(await screen.findByRole('heading', { level: 1, name: /Aujourd.hui/ })).toBeVisible();
      expect(router.state.location.pathname).toBe('/aujourdhui');
    },
  );

  it('pendant la vérification de session : « Chargement… », pas de formulaire', async () => {
    const pending = deferred<Reply>();
    renderAuthApp('/connexion', { getSession: pending.promise });
    expect(await screen.findByRole('status')).toHaveTextContent('Chargement…');
    expect(screen.queryByLabelText('E-mail')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Se connecter' })).not.toBeInTheDocument();
    pending.resolve({ body: null });
    expect(await screen.findByLabelText('E-mail')).toBeVisible();
  });

  it('sans session : le formulaire s’affiche, sans sidebar ni panneau droit', async () => {
    const { router } = renderAuthApp('/connexion', { session: null });
    expect(await screen.findByLabelText('E-mail')).toBeVisible();
    expect(router.state.location.pathname).toBe('/connexion');
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });
});
