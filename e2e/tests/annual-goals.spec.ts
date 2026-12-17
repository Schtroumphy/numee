import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { signUpViaUi, uniqueEmail } from '../src/helpers';

const PASSWORD = 'MotDePasse-e2e-123';

/** PNG 1x1 valide (signature + IHDR + IDAT + IEND). */
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

function tempFile(name: string, content: Buffer | string): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'numee-e2e-'));
  const file = path.join(dir, name);
  writeFileSync(file, content);
  return file;
}

test.describe('Objectifs annuels (xt2.3)', () => {
  test('CA1 : créer un objectif sur /annee et le retrouver après rechargement', async ({
    page,
  }) => {
    await signUpViaUi(page, uniqueEmail(), PASSWORD);
    await page.goto('/annee');
    await page.getByRole('button', { name: /Nouvel objectif/i }).click();
    await page.getByLabel(/^titre/i).fill('Courir un semi-marathon');
    await page.getByLabel(/^domaine/i).selectOption({ label: '🌿 Santé' });
    await page.getByRole('button', { name: /^(créer l'objectif|enregistrer)/i }).click();
    await expect(page.getByRole('heading', { name: 'Courir un semi-marathon' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Courir un semi-marathon' })).toBeVisible();
  });

  test('CA2 : un titre vide est refusé avec le message de la spec', async ({ page }) => {
    await signUpViaUi(page, uniqueEmail(), PASSWORD);
    await page.goto('/annee');
    await page.getByRole('button', { name: /Nouvel objectif/i }).click();
    await page.getByLabel(/^domaine/i).selectOption({ label: '🌿 Santé' });
    await page.getByRole('button', { name: /^(créer l'objectif|enregistrer)/i }).click();
    await expect(page.getByText("Le titre de l'objectif est obligatoire.")).toBeVisible();
  });

  test('CA3 : modifier la progression et la retrouver après rechargement', async ({ page }) => {
    await signUpViaUi(page, uniqueEmail(), PASSWORD);
    await page.goto('/annee');
    await page.getByRole('button', { name: /Nouvel objectif/i }).click();
    await page.getByLabel(/^titre/i).fill('Épargne');
    await page.getByLabel(/^domaine/i).selectOption({ label: '💰 Finances' });
    await page.getByRole('button', { name: /^(créer l'objectif|enregistrer)/i }).click();
    await page.getByRole('button', { name: /Modifier Épargne/i }).click();
    await page.getByRole('spinbutton', { name: /^progression/i }).fill('65');
    await page.getByRole('button', { name: /^enregistrer/i }).click();
    await page.reload();
    await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '65');
  });

  test('CA4 · CA5 : choisir une image, recharger, la retirer ; un faux PNG est refusé', async ({
    page,
  }) => {
    await signUpViaUi(page, uniqueEmail(), PASSWORD);
    await page.goto('/annee');
    await page.getByRole('button', { name: /Nouvel objectif/i }).click();
    await page.getByLabel(/^titre/i).fill('Voyage au Japon');
    await page.getByLabel(/^domaine/i).selectOption({ label: '✈️ Voyages' });
    await page.getByRole('button', { name: /^(créer l'objectif|enregistrer)/i }).click();
    await expect(page.getByRole('heading', { name: 'Voyage au Japon' })).toBeVisible();

    await page.locator('input[type="file"]').setInputFiles(tempFile('faux.png', '<svg></svg>'));
    await expect(
      page.getByText('Image non acceptée : formats JPEG, PNG, WebP ou GIF, 5 Mo maximum.'),
    ).toBeVisible();

    await page.locator('input[type="file"]').setInputFiles(tempFile('photo.png', PNG_1X1));
    await expect(page.getByRole('img')).toBeVisible();
    await page.reload();
    await expect(page.getByRole('img')).toBeVisible();

    await page.getByRole('button', { name: /Retirer l.image de Voyage au Japon/i }).click();
    await expect(page.getByRole('img')).toHaveCount(0);
    await expect(
      page.getByRole('listitem').filter({ hasText: 'Voyage au Japon' }).getByText('✈️'),
    ).toBeVisible();
  });

  test('CA6 : archiver, retrouver dans les archives, désarchiver', async ({ page }) => {
    await signUpViaUi(page, uniqueEmail(), PASSWORD);
    await page.goto('/annee');
    await page.getByRole('button', { name: /Nouvel objectif/i }).click();
    await page.getByLabel(/^titre/i).fill('À archiver');
    await page.getByLabel(/^domaine/i).selectOption({ label: '🏡 Maison' });
    await page.getByRole('button', { name: /^(créer l'objectif|enregistrer)/i }).click();

    await page.getByRole('button', { name: /Archiver À archiver/i }).click();
    await expect(page.getByRole('alertdialog')).toContainText(
      'Vous pourrez le retrouver dans les archives.',
    );
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: /^archiver/i })
      .click();
    await expect(page.getByText('Aucun objectif pour cette année')).toBeVisible();

    await page.getByRole('button', { name: /Archivés/i }).click();
    await expect(page.getByRole('heading', { name: 'À archiver' })).toBeVisible();
    await page.getByRole('button', { name: /Désarchiver À archiver/i }).click();
    await expect(page.getByRole('button', { name: /Modifier À archiver/i })).toBeVisible();
  });

  test('CA7 : un autre compte ne voit pas les objectifs', async ({ browser }) => {
    const a = await browser.newContext();
    const b = await browser.newContext();
    const pageA = await a.newPage();
    const pageB = await b.newPage();
    await signUpViaUi(pageA, uniqueEmail(), PASSWORD);
    await pageA.goto('/annee');
    await pageA.getByRole('button', { name: /Nouvel objectif/i }).click();
    await pageA.getByLabel(/^titre/i).fill('Objectif privé de A');
    await pageA.getByLabel(/^domaine/i).selectOption({ label: '🌿 Santé' });
    await pageA.getByRole('button', { name: /^(créer l'objectif|enregistrer)/i }).click();
    await expect(pageA.getByRole('heading', { name: 'Objectif privé de A' })).toBeVisible();

    await signUpViaUi(pageB, uniqueEmail(), PASSWORD);
    await pageB.goto('/annee');
    await expect(pageB.getByText('Aucun objectif pour cette année')).toBeVisible();
    await expect(pageB.getByRole('heading', { name: 'Objectif privé de A' })).toHaveCount(0);
    await a.close();
    await b.close();
  });
});
