import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { auditA11y, formatViolations } from './axe';
import { apiError, renderAuthApp } from './auth-harness';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('CA8 · audit axe-core des pages d’authentification (color-contrast exclu : couvert par les tokens)', () => {
  it.each([
    ['Connexion', '/connexion', 'Connexion · Numee'],
    ['Inscription', '/inscription', 'Inscription · Numee'],
  ])('%s : aucune violation, un seul h1, titre de document', async (_label, path, title) => {
    const { container } = renderAuthApp(path, { session: null });
    await screen.findByLabelText('E-mail');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(document.title).toBe(title);
    const violations = await auditA11y(container);
    expect(violations, formatViolations(violations)).toEqual([]);
  });

  it.each([
    ['Connexion', '/connexion'],
    ['Inscription', '/inscription'],
  ])('%s avec erreurs de validation affichées : aucune violation', async (_label, path) => {
    const { container, user } = renderAuthApp(path, { session: null });
    await screen.findByLabelText('E-mail');
    await user.click(screen.getByRole('button', { name: /Se connecter|Créer mon compte/ }));
    expect(container.querySelectorAll('[aria-invalid="true"]').length).toBeGreaterThan(0);
    const violations = await auditA11y(container);
    expect(violations, formatViolations(violations)).toEqual([]);
  });

  it('Connexion avec erreur d’API (role=alert) : aucune violation', async () => {
    const { container, user } = renderAuthApp('/connexion', {
      session: null,
      signIn: apiError(401, 'invalid_credentials', 'x'),
    });
    await user.type(await screen.findByLabelText('E-mail'), 'a@b.fr');
    await user.type(screen.getByLabelText('Mot de passe'), 'motdepasse1{Enter}');
    expect(await screen.findByRole('alert')).toBeVisible();
    const violations = await auditA11y(container);
    expect(violations, formatViolations(violations)).toEqual([]);
  });

  it('Connexion, mot de passe affiché : aucune violation', async () => {
    const { container, user } = renderAuthApp('/connexion', { session: null });
    await user.click(await screen.findByRole('button', { name: 'Afficher le mot de passe' }));
    const violations = await auditA11y(container);
    expect(violations, formatViolations(violations)).toEqual([]);
  });

  it('état « Chargement… » de la garde : aucune violation', async () => {
    const { container } = renderAuthApp('/mois', {
      session: null,
      getSession: new Promise(() => {}),
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Chargement…');
    const violations = await auditA11y(container);
    expect(violations, formatViolations(violations)).toEqual([]);
  });

  it('page protégée avec bouton de déconnexion : aucune violation', async () => {
    const { container } = renderAuthApp('/mois');
    await screen.findByRole('heading', { level: 1, name: 'Mois' });
    expect(screen.getByRole('button', { name: 'Se déconnecter' })).toBeVisible();
    const violations = await auditA11y(container);
    expect(violations, formatViolations(violations)).toEqual([]);
  });
});
