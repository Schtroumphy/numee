import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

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
