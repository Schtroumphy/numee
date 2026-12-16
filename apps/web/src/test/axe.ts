import axe from 'axe-core';

/**
 * Audit axe-core d'un conteneur. `color-contrast` est désactivé : jsdom ne calcule pas les couleurs
 * rendues ; le contraste est couvert par `theme/contrast.test.ts` (ratios WCAG des paires de tokens).
 */
export async function auditA11y(container: Element): Promise<axe.Result[]> {
  const results = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
  return results.violations;
}

export function formatViolations(violations: axe.Result[]): string {
  return violations
    .map(
      (v) =>
        `${v.id} (${v.impact ?? '?'}): ${v.help}\n${v.nodes.map((n) => `  ${n.html}`).join('\n')}`,
    )
    .join('\n');
}
