import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  apiError,
  deferred,
  renderAuthApp,
  USER,
  type HarnessOptions,
  type Reply,
} from '../../test/auth-harness';

const NETWORK_FAILURE: Reply = 'network';

afterEach(() => {
  vi.unstubAllGlobals();
});

const SIGN_IN = '/auth/sign-in/email';

async function setup(path = '/connexion', options: HarnessOptions = {}) {
  const harness = renderAuthApp(path, { session: null, ...options });
  const email = await screen.findByLabelText('E-mail');
  const password = screen.getByLabelText('Mot de passe');
  return { ...harness, email, password };
}

const submitButton = () => screen.getByRole('button', { name: /^(Se connecter|Connexion…)$/ });

describe('CA8 · structure de la page de connexion', () => {
  it('un seul h1, titre de document, lien croisé, pas de sidebar ni de mot de passe oublié', async () => {
    await setup();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(document.title).toBe('Connexion · Numee');
    expect(screen.getByText('Pas encore de compte ?')).toBeVisible();
    expect(screen.getByRole('link', { name: "S'inscrire" })).toHaveAttribute(
      'href',
      '/inscription',
    );
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(screen.queryByText(/oublié/i)).not.toBeInTheDocument();
  });

  it('champs : labels visibles, types et autocomplete', async () => {
    const { email, password } = await setup();
    expect(email).toHaveAttribute('type', 'email');
    expect(email).toHaveAttribute('autocomplete', 'email');
    expect(password).toHaveAttribute('type', 'password');
    expect(password).toHaveAttribute('autocomplete', 'current-password');
    expect(screen.queryByLabelText('Nom (facultatif)')).not.toBeInTheDocument();
    expect(submitButton()).toHaveAttribute('type', 'submit');
  });

  it('afficher/masquer le mot de passe au clavier (aria-pressed)', async () => {
    const { password, user } = await setup();
    const toggle = screen.getByRole('button', { name: 'Afficher le mot de passe' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    toggle.focus();
    await user.keyboard('{Enter}');
    expect(password).toHaveAttribute('type', 'text');
    const masquer = screen.getByRole('button', { name: 'Masquer le mot de passe' });
    expect(masquer).toHaveAttribute('aria-pressed', 'true');
    await user.keyboard(' ');
    expect(password).toHaveAttribute('type', 'password');
  });

  it('ordre de tabulation logique : e-mail, mot de passe, afficher, envoyer, lien', async () => {
    const { user, email, password } = await setup();
    await user.tab();
    expect(email).toHaveFocus();
    await user.tab();
    expect(password).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Afficher le mot de passe' })).toHaveFocus();
    await user.tab();
    expect(submitButton()).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('link', { name: "S'inscrire" })).toHaveFocus();
  });
});

describe('CA4 · connexion réussie', () => {
  it('e-mail normalisé (espaces, casse), Entrée soumet, arrivée sur l’accueil sans rechargement', async () => {
    const { user, email, password, calls, router } = await setup();
    await user.type(email, '  Prysca@Example.COM  ');
    await user.type(password, 'motdepasse1{Enter}');
    expect(await screen.findByRole('heading', { level: 1, name: /Aujourd.hui/ })).toBeVisible();
    expect(router.state.location.pathname).toBe('/aujourdhui');
    const sent = calls(SIGN_IN);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.method).toBe('POST');
    expect(sent[0]?.body).toEqual({ email: 'prysca@example.com', password: 'motdepasse1' });
    expect(sent[0]?.init?.credentials).toBe('same-origin');
  });

  it('retour sur la page demandée : /mois → connexion → /mois', async () => {
    const { user, email, password, router } = await setup('/mois');
    expect(router.state.location.pathname).toBe('/connexion');
    await user.type(email, USER.email);
    await user.type(password, 'motdepasse1');
    await user.click(submitButton());
    expect(await screen.findByRole('heading', { level: 1, name: 'Mois' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/mois');
  });

  it.each([['//evil.com'], ['https://autre.site'], ['javascript:alert(1)'], ['/\\evil.com']])(
    '?retour= hostile %s : ignoré, accueil',
    async (retour) => {
      const { user, email, password, router } = await setup(
        `/connexion?retour=${encodeURIComponent(retour)}`,
      );
      await user.type(email, USER.email);
      await user.type(password, 'motdepasse1');
      await user.click(submitButton());
      expect(await screen.findByRole('heading', { level: 1, name: /Aujourd.hui/ })).toBeVisible();
      expect(router.state.location.pathname).toBe('/aujourdhui');
    },
  );

  it('l’état de session est mis à jour : la page protégée reste affichée sans nouvelle connexion', async () => {
    const { user, email, password, router } = await setup();
    await user.type(email, USER.email);
    await user.type(password, 'motdepasse1{Enter}');
    await screen.findByRole('heading', { level: 1, name: /Aujourd.hui/ });
    await router.navigate('/semaine');
    expect(await screen.findByRole('heading', { level: 1, name: 'Semaine' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/semaine');
  });

  it('aucune donnée d’authentification dans le stockage du navigateur', async () => {
    const { user, email, password } = await setup();
    await user.type(email, USER.email);
    await user.type(password, 'motdepasse1{Enter}');
    await screen.findByRole('heading', { level: 1, name: /Aujourd.hui/ });
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
});

describe('CA5 · validation locale (aucun appel API)', () => {
  it('formulaire vide : « Ce champ est obligatoire. » par champ, focus sur le premier, aucun appel', async () => {
    const { user, email, password, calls } = await setup();
    await user.click(submitButton());
    expect(calls(SIGN_IN)).toHaveLength(0);
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveAccessibleDescription('Ce champ est obligatoire.');
    expect(password).toHaveAttribute('aria-invalid', 'true');
    expect(password).toHaveAccessibleDescription('Ce champ est obligatoire.');
    expect(email).toHaveFocus();
  });

  it('e-mail mal formé : message dédié, focus sur l’e-mail, aucun appel', async () => {
    const { user, email, password, calls } = await setup();
    await user.type(email, 'pas-un-email');
    await user.type(password, 'motdepasse1{Enter}');
    expect(calls(SIGN_IN)).toHaveLength(0);
    expect(email).toHaveAccessibleDescription('Saisissez une adresse e-mail valide.');
    expect(email).toHaveFocus();
    expect(password).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('e-mail valide, mot de passe vide : focus sur le mot de passe', async () => {
    const { user, email, password, calls } = await setup();
    await user.type(email, USER.email);
    await user.click(submitButton());
    expect(calls(SIGN_IN)).toHaveLength(0);
    expect(email).not.toHaveAttribute('aria-invalid', 'true');
    expect(password).toHaveAccessibleDescription('Ce champ est obligatoire.');
    expect(password).toHaveFocus();
  });

  it('l’erreur d’un champ disparaît une fois corrigée et le formulaire repart', async () => {
    const { user, email, password, calls } = await setup();
    await user.type(email, 'abc');
    await user.type(password, 'motdepasse1{Enter}');
    expect(email).toHaveAttribute('aria-invalid', 'true');
    await user.clear(email);
    await user.type(email, USER.email);
    await user.click(submitButton());
    expect(await screen.findByRole('heading', { level: 1, name: /Aujourd.hui/ })).toBeVisible();
    expect(calls(SIGN_IN)).toHaveLength(1);
  });
});

describe('CA6 · erreurs de l’API', () => {
  async function submitWith(failure: Reply | Promise<Reply>) {
    const ctx = await setup('/connexion', { signIn: failure });
    await ctx.user.type(ctx.email, 'prysca@example.com');
    await ctx.user.type(ctx.password, 'mauvais-mot-de-passe');
    await ctx.user.click(submitButton());
    return ctx;
  }

  it.each([
    [
      '401 identifiants incorrects',
      apiError(401, 'invalid_credentials', 'Compte introuvable'),
      'E-mail ou mot de passe incorrect.',
    ],
    ['400 données invalides', apiError(400, 'validation_error', 'x'), 'Données invalides.'],
    [
      '429 sans Retry-After',
      apiError(429, 'too_many_requests', 'x'),
      'Trop de tentatives. Réessayez dans quelques instants.',
    ],
    ['500', apiError(500, 'internal_error', 'trace SQL'), 'Une erreur est survenue.'],
    ['réseau indisponible', NETWORK_FAILURE, 'Une erreur est survenue.'],
  ])('%s : message FR, e-mail conservé, mot de passe vidé', async (_label, failure, text) => {
    const { email, password } = await submitWith(failure);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(text);
    expect(email).toHaveValue('prysca@example.com');
    expect(password).toHaveValue('');
    expect(screen.queryByText(/SQL|trace|Compte introuvable/)).not.toBeInTheDocument();
  });

  it('429 avec Retry-After : message de base complété par le délai', async () => {
    await submitWith(apiError(429, 'too_many_requests', 'x', { 'Retry-After': '45' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Trop de tentatives.');
    expect(alert).toHaveTextContent('45');
  });

  it('l’erreur globale est en haut du formulaire (avant les champs)', async () => {
    const { email } = await submitWith(apiError(401, 'invalid_credentials', 'x'));
    const alert = await screen.findByRole('alert');
    expect(alert.compareDocumentPosition(email) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('l’utilisatrice reste sur la connexion et peut réessayer avec succès', async () => {
    const { user, email, password, state, router } = await submitWith(
      apiError(401, 'invalid_credentials', 'x'),
    );
    await screen.findByRole('alert');
    expect(router.state.location.pathname).toBe('/connexion');
    expect(submitButton()).toBeEnabled();
    state.signIn = undefined;
    await user.type(password, 'motdepasse1');
    expect(email).toHaveValue('prysca@example.com');
    await user.click(submitButton());
    expect(await screen.findByRole('heading', { level: 1, name: /Aujourd.hui/ })).toBeVisible();
  });

  it('pendant l’envoi : bouton désactivé « Connexion… » (aria-busy), un seul appel malgré les doubles envois', async () => {
    const pending = deferred<Reply>();
    const { user, email, password, calls } = await setup('/connexion', {
      signIn: pending.promise,
    });
    await user.type(email, USER.email);
    await user.type(password, 'motdepasse1');
    await user.click(submitButton());
    const busy = await screen.findByRole('button', { name: 'Connexion…' });
    expect(busy).toBeDisabled();
    expect(busy).toHaveAttribute('aria-busy', 'true');
    await user.click(busy);
    await user.type(password, '{Enter}');
    expect(calls(SIGN_IN)).toHaveLength(1);

    pending.resolve({ body: { user: USER } });
    expect(await screen.findByRole('heading', { level: 1, name: /Aujourd.hui/ })).toBeVisible();
    expect(calls(SIGN_IN)).toHaveLength(1);
  });

  it('après erreur, le bouton retrouve son libellé « Se connecter » et n’est plus occupé', async () => {
    await submitWith(apiError(401, 'invalid_credentials', 'x'));
    await screen.findByRole('alert');
    await waitFor(() => expect(submitButton()).toHaveAccessibleName('Se connecter'));
    expect(submitButton()).not.toHaveAttribute('aria-busy', 'true');
    expect(within(document.body).queryByText('Connexion…')).not.toBeInTheDocument();
  });
});
