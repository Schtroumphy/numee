import { expect, test } from '@playwright/test';
import { expectedTexts, signUpViaUi, uniqueEmail } from '../src/helpers';

// CA6, CA7 : chaque test crée son propre compte (e-mail unique), aucune dépendance entre tests.
const PASSWORD = 'MotDePasse-e2e-123';

test.describe("Parcours d'authentification", () => {
  test('CA6a : une page protégée sans session redirige vers /connexion?retour=…', async ({
    page,
  }) => {
    await page.goto('/semaine');
    await expect(page).toHaveURL(/\/connexion\?retour=%2Fsemaine$/);
    await expect(page.getByRole('heading', { name: expectedTexts.loginTitle })).toBeVisible();
  });

  test('CA6b : l’inscription connecte et arrive sur l’accueil', async ({ page }) => {
    await signUpViaUi(page, uniqueEmail(), PASSWORD);
    await expect(page).toHaveURL(/\/aujourdhui$/);
    await expect(page.getByRole('button', { name: expectedTexts.signOut })).toBeVisible();
  });

  test('CA6c : se déconnecter ramène à /connexion et protège de nouveau', async ({ page }) => {
    await signUpViaUi(page, uniqueEmail(), PASSWORD);
    await page.getByRole('button', { name: expectedTexts.signOut }).click();
    await expect(page).toHaveURL(/\/connexion/);
    await page.goto('/semaine');
    await expect(page).toHaveURL(/\/connexion\?retour=%2Fsemaine$/);
  });

  test('CA6d : la connexion revient sur la page demandée initialement', async ({ page }) => {
    const email = uniqueEmail();
    await signUpViaUi(page, email, PASSWORD);
    await page.getByRole('button', { name: expectedTexts.signOut }).click();
    await expect(page).toHaveURL(/\/connexion/);

    await page.goto('/semaine');
    await expect(page).toHaveURL(/\/connexion\?retour=%2Fsemaine$/);
    await page.getByLabel(expectedTexts.email).fill(email);
    await page.getByLabel(expectedTexts.password, { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: expectedTexts.loginSubmit }).click();
    await expect(page).toHaveURL(/\/semaine$/);
  });

  test('CA6e : un mauvais mot de passe affiche l’erreur sans connecter', async ({ page }) => {
    const email = uniqueEmail();
    await signUpViaUi(page, email, PASSWORD);
    await page.getByRole('button', { name: expectedTexts.signOut }).click();
    await expect(page).toHaveURL(/\/connexion/);

    await page.getByLabel(expectedTexts.email).fill(email);
    await page.getByLabel(expectedTexts.password, { exact: true }).fill('mauvais-mot-de-passe');
    await page.getByRole('button', { name: expectedTexts.loginSubmit }).click();
    await expect(page.getByText('E-mail ou mot de passe incorrect.')).toBeVisible();
    await expect(page).toHaveURL(/\/connexion/);
    await expect(page.getByRole('button', { name: expectedTexts.signOut })).toHaveCount(0);
  });
});
