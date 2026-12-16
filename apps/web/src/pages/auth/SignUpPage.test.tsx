import { screen } from '@testing-library/react';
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

const SIGN_UP = '/auth/sign-up/email';
const PASSWORD_MESSAGE = 'Le mot de passe doit contenir entre 8 et 128 caractères.';

async function setup(path = '/inscription', options: HarnessOptions = {}) {
  const harness = renderAuthApp(path, { session: null, ...options });
  const name = await screen.findByLabelText('Nom (facultatif)');
  const email = screen.getByLabelText('E-mail');
  const password = screen.getByLabelText('Mot de passe');
  return { ...harness, name, email, password };
}

const submitButton = () => screen.getByRole('button', { name: /^(Créer mon compte|Création…)$/ });

describe('CA8 · structure de la page d’inscription', () => {
  it('un seul h1, titre de document, lien croisé, pas de sidebar', async () => {
    await setup();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(document.title).toBe('Inscription · Numee');
    expect(screen.getByText('Déjà un compte ?')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Se connecter' })).toHaveAttribute(
      'href',
      '/connexion',
    );
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('champs : labels, types et autocomplete (name, email, new-password)', async () => {
    const { name, email, password } = await setup();
    expect(name).toHaveAttribute('autocomplete', 'name');
    expect(email).toHaveAttribute('type', 'email');
    expect(email).toHaveAttribute('autocomplete', 'email');
    expect(password).toHaveAttribute('type', 'password');
    expect(password).toHaveAttribute('autocomplete', 'new-password');
  });

  it('ordre de tabulation : nom, e-mail, mot de passe, afficher, envoyer, lien', async () => {
    const { user, name, email, password } = await setup();
    await user.tab();
    expect(name).toHaveFocus();
    await user.tab();
    expect(email).toHaveFocus();
    await user.tab();
    expect(password).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Afficher le mot de passe' })).toHaveFocus();
    await user.tab();
    expect(submitButton()).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('link', { name: 'Se connecter' })).toHaveFocus();
  });
});

describe('CA3 · inscription réussie', () => {
  it('envoie nom, e-mail normalisé et mot de passe ; arrive sur l’accueil sans rechargement', async () => {
    const { user, name, email, password, calls, router } = await setup();
    await user.type(name, 'Prysca');
    await user.type(email, ' Prysca@Example.com ');
    await user.type(password, 'motdepasse1{Enter}');
    expect(await screen.findByRole('heading', { level: 1, name: /Aujourd.hui/ })).toBeVisible();
    expect(router.state.location.pathname).toBe('/aujourdhui');
    const sent = calls(SIGN_UP);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.method).toBe('POST');
    expect(sent[0]?.body).toEqual({
      email: 'prysca@example.com',
      password: 'motdepasse1',
      name: 'Prysca',
    });
  });

  it('nom vide : la clé name est omise du corps', async () => {
    const { user, email, password, calls } = await setup();
    await user.type(email, USER.email);
    await user.type(password, 'motdepasse1');
    await user.click(submitButton());
    await screen.findByRole('heading', { level: 1, name: /Aujourd.hui/ });
    const body = calls(SIGN_UP)[0]?.body as Record<string, unknown>;
    expect(body).toEqual({ email: USER.email, password: 'motdepasse1' });
    expect('name' in body).toBe(false);
  });

  it('retour sur la page demandée après inscription', async () => {
    const { user, email, password, router } = await setup('/inscription?retour=%2Fannee');
    await user.type(email, USER.email);
    await user.type(password, 'motdepasse1');
    await user.click(submitButton());
    expect(await screen.findByRole('heading', { level: 1, name: 'Année' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/annee');
  });

  it.each([['//evil.com'], ['https://autre.site'], ['javascript:alert(1)']])(
    '?retour= hostile %s : accueil',
    async (retour) => {
      const { user, email, password, router } = await setup(
        `/inscription?retour=${encodeURIComponent(retour)}`,
      );
      await user.type(email, USER.email);
      await user.type(password, 'motdepasse1');
      await user.click(submitButton());
      expect(await screen.findByRole('heading', { level: 1, name: /Aujourd.hui/ })).toBeVisible();
      expect(router.state.location.pathname).toBe('/aujourdhui');
    },
  );

  it.each([8, 128])('mot de passe de %i caractères accepté (bornes incluses)', async (length) => {
    const { user, email, password, calls } = await setup();
    await user.type(email, USER.email);
    await user.click(password);
    await user.paste('a'.repeat(length));
    await user.click(submitButton());
    await screen.findByRole('heading', { level: 1, name: /Aujourd.hui/ });
    expect(calls(SIGN_UP)).toHaveLength(1);
  });

  it('nom de 100 caractères accepté', async () => {
    const { user, name, email, password, calls } = await setup();
    await user.click(name);
    await user.paste('n'.repeat(100));
    await user.type(email, USER.email);
    await user.type(password, 'motdepasse1');
    await user.click(submitButton());
    await screen.findByRole('heading', { level: 1, name: /Aujourd.hui/ });
    expect(calls(SIGN_UP)).toHaveLength(1);
  });
});

describe('CA5 · validation locale (aucun appel API)', () => {
  it.each([7, 129])('mot de passe de %i caractères refusé', async (length) => {
    const { user, email, password, calls } = await setup();
    await user.type(email, USER.email);
    await user.click(password);
    await user.paste('a'.repeat(length));
    await user.click(submitButton());
    expect(calls(SIGN_UP)).toHaveLength(0);
    expect(password).toHaveAttribute('aria-invalid', 'true');
    expect(password).toHaveAccessibleDescription(PASSWORD_MESSAGE);
    expect(password).toHaveFocus();
  });

  it('nom de 101 caractères refusé, focus sur le nom', async () => {
    const { user, name, email, password, calls } = await setup();
    await user.click(name);
    await user.paste('n'.repeat(101));
    await user.type(email, USER.email);
    await user.type(password, 'motdepasse1');
    await user.click(submitButton());
    expect(calls(SIGN_UP)).toHaveLength(0);
    expect(name).toHaveAccessibleDescription('Le nom ne peut pas dépasser 100 caractères.');
    expect(name).toHaveFocus();
  });

  it('e-mail mal formé et champ obligatoire vide : un message par champ, focus sur le premier en erreur', async () => {
    const { user, name, email, password, calls } = await setup();
    await user.type(name, 'Prysca');
    await user.type(email, 'pas-un-email');
    await user.click(submitButton());
    expect(calls(SIGN_UP)).toHaveLength(0);
    expect(email).toHaveAccessibleDescription('Saisissez une adresse e-mail valide.');
    expect(password).toHaveAccessibleDescription('Ce champ est obligatoire.');
    expect(name).not.toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveFocus();
  });

  it('plusieurs champs en erreur : le focus va au premier dans l’ordre du formulaire', async () => {
    const { user, name, email, calls } = await setup();
    await user.click(name);
    await user.paste('n'.repeat(101));
    await user.click(submitButton());
    expect(calls(SIGN_UP)).toHaveLength(0);
    expect(name).toHaveFocus();
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveAccessibleDescription('Ce champ est obligatoire.');
  });
});

describe('CA6 · erreurs de l’API', () => {
  async function submitWith(failure: Reply | Promise<Reply>) {
    const ctx = await setup('/inscription', { signUp: failure });
    await ctx.user.type(ctx.name, 'Prysca');
    await ctx.user.type(ctx.email, 'prysca@example.com');
    await ctx.user.type(ctx.password, 'motdepasse1');
    await ctx.user.click(submitButton());
    return ctx;
  }

  it.each([
    [
      '422 inscription refusée',
      apiError(422, 'sign_up_refused', 'Cet e-mail est déjà utilisé'),
      'Impossible de créer le compte avec ces informations.',
    ],
    ['400 données invalides', apiError(400, 'validation_error', 'x'), 'Données invalides.'],
    [
      '429 sans Retry-After',
      apiError(429, 'too_many_requests', 'x'),
      'Trop de tentatives. Réessayez dans quelques instants.',
    ],
    ['500', apiError(500, 'internal_error', 'trace'), 'Une erreur est survenue.'],
    ['réseau indisponible', NETWORK_FAILURE, 'Une erreur est survenue.'],
  ])(
    '%s : message FR, e-mail et nom conservés, mot de passe vidé',
    async (_label, failure, text) => {
      const { name, email, password } = await submitWith(failure);
      expect(await screen.findByRole('alert')).toHaveTextContent(text);
      expect(email).toHaveValue('prysca@example.com');
      expect(name).toHaveValue('Prysca');
      expect(password).toHaveValue('');
      expect(screen.queryByText(/déjà utilisé|trace/i)).not.toBeInTheDocument();
    },
  );

  it('429 avec Retry-After : délai affiché', async () => {
    await submitWith(apiError(429, 'too_many_requests', 'x', { 'Retry-After': '20' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Trop de tentatives.');
    expect(alert).toHaveTextContent('20');
  });

  it('le message du 422 ne révèle pas l’existence du compte', async () => {
    await submitWith(apiError(422, 'sign_up_refused', 'x'));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).not.toMatch(/existe|déjà|utilisé|pris/i);
  });

  it('pendant l’envoi : bouton « Création… » désactivé, un seul appel malgré les doubles envois', async () => {
    const pending = deferred<Reply>();
    const { user, email, password, calls } = await setup('/inscription', {
      signUp: pending.promise,
    });
    await user.type(email, USER.email);
    await user.type(password, 'motdepasse1');
    await user.click(submitButton());
    const busy = await screen.findByRole('button', { name: 'Création…' });
    expect(busy).toBeDisabled();
    expect(busy).toHaveAttribute('aria-busy', 'true');
    await user.click(busy);
    await user.type(password, '{Enter}');
    expect(calls(SIGN_UP)).toHaveLength(1);
    pending.resolve({ body: { user: USER } });
    expect(await screen.findByRole('heading', { level: 1, name: /Aujourd.hui/ })).toBeVisible();
    expect(calls(SIGN_UP)).toHaveLength(1);
  });
});
