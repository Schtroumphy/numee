import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { signUpViaUi, uniqueEmail } from '../src/helpers';

// Audit d'accessibilité (ADR 0006) : WCAG 2.x A et AA, contraste inclus, aucune règle désactivée.
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

for (const [path, title] of [
  ['/connexion', 'Connexion'],
  ['/inscription', 'Inscription'],
] as const) {
  test(`axe : ${path} sans violation WCAG A/AA`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    const lisible = violations.map(
      (v) =>
        `${v.id} (${v.impact}) : ${v.help} -> ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`,
    );
    expect(lisible, lisible.join('\n')).toEqual([]);
  });
}

// Écran Année (xt2.4) : vision board et liste, avec un objectif pour auditer les tuiles et lignes.
for (const view of ['Vision board', 'Liste'] as const) {
  test(`axe : /annee en vue « ${view} » sans violation WCAG A/AA`, async ({ page }) => {
    await signUpViaUi(page, uniqueEmail(), 'MotDePasse-e2e-123');
    await page.goto('/annee');
    await page.getByRole('button', { name: /Nouvel objectif/i }).click();
    await page.getByLabel(/^titre/i).fill('Courir un semi-marathon');
    await page.getByLabel(/^domaine/i).selectOption({ label: '🌿 Santé' });
    await page.getByRole('button', { name: /^(créer l'objectif|enregistrer)/i }).click();
    await expect(page.getByText('Courir un semi-marathon', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: view, exact: true }).click();
    await expect(page.getByRole('button', { name: view, exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    const lisible = violations.map(
      (v) =>
        `${v.id} (${v.impact}) : ${v.help} -> ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`,
    );
    expect(lisible, lisible.join('\n')).toEqual([]);
  });
}
