import { expect, test } from '@playwright/test';
import { signUpViaUi, uniqueEmail } from '../src/helpers';

const PASSWORD = 'MotDePasse-e2e-123';
const DEFAULTS = ['Santé', 'Voyages', 'Carrière', 'Finances', 'Maison', 'Relations'];

test.describe('Domaines de vie (xt2.2)', () => {
  test('CA1 · CA2 : après inscription, l’écran Année montre les 6 domaines par défaut dans l’ordre', async ({
    page,
  }) => {
    await signUpViaUi(page, uniqueEmail(), PASSWORD);
    await page.goto('/annee');
    for (const name of DEFAULTS) await expect(page.getByText(name, { exact: true })).toBeVisible();
    const text = await page.getByRole('list').filter({ hasText: 'Santé' }).first().innerText();
    const positions = DEFAULTS.map((n) => text.indexOf(n));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(positions.every((p) => p >= 0)).toBe(true);
  });

  test('CA5 : réordonner au clavier puis recharger conserve l’ordre', async ({ page }) => {
    await signUpViaUi(page, uniqueEmail(), PASSWORD);
    await page.goto('/annee');
    await page.getByRole('button', { name: /Descendre Santé/i }).click();
    await expect(page.getByRole('button', { name: /Monter Santé/i })).toBeEnabled();
    await page.reload();
    const text = await page.getByRole('list').filter({ hasText: 'Santé' }).first().innerText();
    expect(text.indexOf('Voyages')).toBeLessThan(text.indexOf('Santé'));
    expect(text.indexOf('Santé')).toBeLessThan(text.indexOf('Carrière'));
  });

  test('CA3 · CA4 · CA6 : créer, renommer puis supprimer un domaine', async ({ page }) => {
    await signUpViaUi(page, uniqueEmail(), PASSWORD);
    await page.goto('/annee');
    await page.getByRole('button', { name: /Ajouter un domaine/i }).click();
    await page.getByLabel(/nom/i).fill('Sport');
    await page.getByRole('button', { name: /^(ajouter|créer|enregistrer)/i }).click();
    await expect(page.getByText('Sport', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: /Modifier Sport/i }).click();
    await page.getByLabel(/nom/i).fill('Sports');
    await page.getByRole('button', { name: /^(enregistrer|modifier|valider)/i }).click();
    await expect(page.getByText('Sports', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: /Supprimer Sports/i }).click();
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: /^supprimer/i })
      .click();
    await expect(page.getByText('Sports', { exact: true })).toHaveCount(0);
  });
});
