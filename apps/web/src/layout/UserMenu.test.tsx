import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderAuthApp, USER } from '../test/auth-harness';

afterEach(() => {
  vi.unstubAllGlobals();
});

const SIGN_OUT = '/auth/sign-out';
const signOutButton = () => screen.getByRole('button', { name: 'Se déconnecter' });

async function connected(path = '/mois', options = {}) {
  const harness = renderAuthApp(path, options);
  await screen.findByRole('heading', { level: 1, name: 'Mois' });
  return harness;
}

describe('CA7 · bouton de déconnexion dans la sidebar', () => {
  it('affiche l’identité de la personne connectée et « Se déconnecter »', async () => {
    await connected();
    expect(screen.getByText(new RegExp(`${USER.name}|${USER.email}`))).toBeVisible();
    expect(signOutButton()).toBeVisible();
  });

  it('clic : POST /auth/sign-out, cache purgé, session nulle, redirection vers /connexion', async () => {
    const { user, client, router, calls } = await connected();
    client.setQueryData(['donnees-privees-test'], { secret: 'agenda de Prysca' });
    expect(client.getQueryCache().getAll().length).toBeGreaterThan(1);

    await user.click(signOutButton());

    expect(await screen.findByRole('heading', { level: 1, name: /Connexion/ })).toBeVisible();
    expect(router.state.location.pathname).toBe('/connexion');
    expect(calls(SIGN_OUT)).toHaveLength(1);
    expect(calls(SIGN_OUT)[0]?.method).toBe('POST');
    expect(client.getQueryData(['donnees-privees-test'])).toBeUndefined();
    expect(client.getQueryData(['session']) ?? null).toBeNull();
    // Aucune donnée d'utilisateur ne survit hormis la session (null) et ce que la page de connexion recrée.
    const keys = client
      .getQueryCache()
      .getAll()
      .map((q) => JSON.stringify(q.queryKey));
    expect(keys.filter((k) => k !== JSON.stringify(['session']))).toEqual([]);
  });

  it('activable au clavier (Entrée)', async () => {
    const { user, router, calls } = await connected();
    signOutButton().focus();
    expect(signOutButton()).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('heading', { level: 1, name: /Connexion/ })).toBeVisible();
    expect(router.state.location.pathname).toBe('/connexion');
    expect(calls(SIGN_OUT)).toHaveLength(1);
  });

  it('activable au clavier (Espace)', async () => {
    const { user, calls } = await connected();
    signOutButton().focus();
    await user.keyboard(' ');
    expect(await screen.findByRole('heading', { level: 1, name: /Connexion/ })).toBeVisible();
    expect(calls(SIGN_OUT)).toHaveLength(1);
  });

  it('Précédent / retour vers une page protégée : la garde renvoie à la connexion', async () => {
    const { user, router } = await connected();
    await user.click(signOutButton());
    await screen.findByRole('heading', { level: 1, name: /Connexion/ });

    await router.navigate('/mois');
    // La garde redirige dans un effet : on attend l'adresse avant de lire la page rendue.
    await waitFor(() => expect(router.state.location.pathname).toBe('/connexion'));
    expect(await screen.findByRole('heading', { level: 1, name: /Connexion/ })).toBeVisible();
    expect(screen.queryByRole('heading', { level: 1, name: 'Mois' })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('la déconnexion remplace l’entrée d’historique (aucun retour vers la page protégée)', async () => {
    const { user, router } = await connected();
    await user.click(signOutButton());
    await screen.findByRole('heading', { level: 1, name: /Connexion/ });
    await router.navigate(-1);
    await waitFor(() => expect(router.state.location.pathname).not.toBe('/mois'));
    expect(screen.queryByRole('heading', { level: 1, name: 'Mois' })).not.toBeInTheDocument();
  });

  it('échec réseau : alerte, état inchangé (page, session et cache conservés)', async () => {
    const { user, client, router } = await connected('/mois', { signOut: 'network' });
    client.setQueryData(['donnees-privees-test'], { secret: 'x' });

    await user.click(signOutButton());

    const alert = await screen.findByRole('alert');
    expect(alert).toBeVisible();
    expect(router.state.location.pathname).toBe('/mois');
    expect(screen.getByRole('heading', { level: 1, name: 'Mois' })).toBeVisible();
    expect(client.getQueryData(['donnees-privees-test'])).toEqual({ secret: 'x' });
    expect(client.getQueryData(['session'])).toBeTruthy();
    expect(within(screen.getByRole('navigation')).getAllByRole('link')).toHaveLength(5);
    expect(signOutButton()).toBeEnabled();
  });

  it('échec 500 : alerte, état inchangé', async () => {
    const { user, router } = await connected('/mois', {
      signOut: { status: 500, body: { error: 'internal_error', message: 'boom' } },
    });
    await user.click(signOutButton());
    expect(await screen.findByRole('alert')).toBeVisible();
    expect(router.state.location.pathname).toBe('/mois');
  });

  it('après reconnexion avec un autre compte, aucune donnée du compte précédent n’est visible', async () => {
    const { user, client } = await connected();
    client.setQueryData(['donnees-privees-test'], { secret: 'compte A' });
    await user.click(signOutButton());
    await screen.findByRole('heading', { level: 1, name: /Connexion/ });
    expect(client.getQueryData(['donnees-privees-test'])).toBeUndefined();
  });
});
