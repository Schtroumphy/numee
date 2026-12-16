import { expect, type Page } from '@playwright/test';

/** Textes visibles attendus (français), alignés sur apps/web/src/i18n/fr.ts. */
export const expectedTexts = {
  loginTitle: 'Connexion',
  loginSubmit: 'Se connecter',
  signUpSubmit: 'Créer mon compte',
  email: 'E-mail',
  password: 'Mot de passe',
  signOut: 'Se déconnecter',
} as const;

let counter = 0;

/** E-mail unique par test et par exécution (aucun compte fixe partagé). */
export function uniqueEmail(): string {
  counter += 1;
  const rand = Math.random().toString(36).slice(2, 10);
  return `e2e-${Date.now()}-${process.pid}-${counter}-${rand}@example.test`;
}

/** Inscrit un compte par l'interface puis attend l'arrivée sur l'accueil. */
export async function signUpViaUi(page: Page, email: string, password: string): Promise<void> {
  await page.goto('/inscription');
  await page.getByLabel(expectedTexts.email).fill(email);
  await page.getByLabel(expectedTexts.password, { exact: true }).fill(password);
  await page.getByRole('button', { name: expectedTexts.signUpSubmit }).click();
  await expect(page).toHaveURL(/\/aujourdhui$/);
}
