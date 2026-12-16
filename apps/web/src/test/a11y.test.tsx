import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { auditA11y, formatViolations } from './axe';
import { mockHealthFetch, renderApp } from './render';

beforeEach(() => {
  mockHealthFetch();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('CA8 · audit axe-core (color-contrast exclu : non calculable en jsdom)', () => {
  it.each([
    ['Aujourd’hui', '/aujourdhui'],
    ['Semaine', '/semaine'],
    ['Mois', '/mois'],
    ['Année', '/annee'],
    ['Suivi', '/suivi'],
    ['Introuvable', '/n-importe-quoi'],
  ])('%s : aucune violation', async (_label, path) => {
    const { container } = renderApp(path);
    await screen.findByRole('heading', { level: 1 });
    const violations = await auditA11y(container);
    expect(violations, formatViolations(violations)).toEqual([]);
  });

  it('l’utilitaire détecte une violation (garde contre un audit vide)', async () => {
    const div = document.createElement('div');
    div.innerHTML = '<img src="x.png"><button></button>';
    document.body.appendChild(div);
    const violations = await auditA11y(div);
    div.remove();
    expect(violations.length).toBeGreaterThan(0);
  });
});
