import { describe, expect, it } from 'vitest';
import { safeReturnPath } from './return-path';
import { HOME_PATH } from './routes';

describe('CA1 · safeReturnPath : cibles internes acceptées', () => {
  it.each(['/mois', '/semaine', '/aujourdhui', '/annee', '/suivi'])('accepte %s', (path) => {
    expect(safeReturnPath(path)).toBe(path);
  });

  it('conserve la recherche', () => {
    expect(safeReturnPath('/mois?semaine=3')).toBe('/mois?semaine=3');
  });
});

describe('CA1 · safeReturnPath : entrées hostiles ou absentes → accueil (pas de redirection ouverte)', () => {
  it.each([
    ['double barre', '//evil.com'],
    ['double barre + chemin', '//evil.com/mois'],
    ['triple barre', '///evil.com'],
    ['barre oblique inverse', '/\\evil.com'],
    ['deux barres obliques inverses', '\\\\evil.com'],
    ['barre oblique inverse seule', '\\evil.com'],
    ['https', 'https://autre.site'],
    ['http', 'http://autre.site/mois'],
    ['http://x (origine factice)', 'http://x/mois'],
    ['schéma relatif', '//autre.site'],
    ['javascript', 'javascript:alert(1)'],
    ['javascript majuscules', 'JavaScript:alert(1)'],
    ['data', 'data:text/html,<script>alert(1)</script>'],
    ['chemin encodé sans barre initiale', '%2f%2fevil.com'],
    ['sans barre initiale', 'mois'],
    ['espace initial', ' /mois'],
    ['espace avant la double barre', ' //evil.com'],
    ['tabulation dans la double barre', '/\t/evil.com'],
    ['saut de ligne', '/mois\n//evil.com'],
    ['caractère nul', '/mois\u0000'],
    ['remontée avec double barre', '/..//evil.com'],
    ['boucle sur la connexion', '/connexion'],
    ['boucle sur la connexion avec recherche', '/connexion?retour=%2Fmois'],
    ['boucle sur l’inscription', '/inscription'],
    ['chaîne vide', ''],
  ])('%s : %j', (_label, raw) => {
    expect(safeReturnPath(raw)).toBe(HOME_PATH);
  });

  it.each([null, undefined])('valeur absente (%s)', (raw) => {
    expect(safeReturnPath(raw as unknown as string)).toBe(HOME_PATH);
  });

  it('le résultat est toujours un chemin interne simple', () => {
    for (const raw of ['//evil.com', '/\\evil.com', 'https://x.y', 'javascript:1', '/mois']) {
      const out = safeReturnPath(raw);
      expect(out.startsWith('/')).toBe(true);
      expect(out.startsWith('//')).toBe(false);
      expect(out).not.toContain('\\');
    }
  });
});
