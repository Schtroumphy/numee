import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { findHardcodedColors } from './color-patterns';

const webRoot = fileURLToPath(new URL('../../', import.meta.url));
const src = join(webRoot, 'src');

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const isCode = (f: string) => /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f);

const authFiles = [
  ...walk(join(src, 'components/ui')),
  ...walk(join(src, 'pages/auth')),
  join(src, 'layout/UserMenu.tsx'),
].filter((f) => isCode(f));

describe('CA8 · UI d’authentification : rouge/ambre/vert réservés à la charge', () => {
  it('le scan couvre les composants attendus (garde contre un scan vide)', () => {
    const names = authFiles.map((f) => relative(src, f));
    for (const expected of [
      'components/ui/Field.tsx',
      'components/ui/Button.tsx',
      'components/ui/FormError.tsx',
      'pages/auth/LoginPage.tsx',
      'pages/auth/SignUpPage.tsx',
      'layout/UserMenu.tsx',
    ]) {
      expect(names, expected).toContain(expected);
    }
  });

  it.each(authFiles.map((f) => [relative(src, f), f] as const))(
    '%s : ni load-* ni fridge',
    (_rel, file) => {
      expect(readFileSync(file, 'utf8')).not.toMatch(/load-(high|mid|low)|fridge/);
    },
  );

  it.each(authFiles.map((f) => [relative(src, f), f] as const))(
    '%s : aucune couleur en dur',
    (_rel, file) => {
      expect(findHardcodedColors(readFileSync(file, 'utf8')), file).toEqual([]);
    },
  );

  it('l’erreur utilise le token dédié (error), jamais la couleur seule : icône + texte', () => {
    const formError = join(src, 'components/ui/FormError.tsx');
    expect(existsSync(formError)).toBe(true);
    const source = readFileSync(formError, 'utf8');
    expect(source).toMatch(/error/);
    expect(source).toMatch(/role=["']alert["']/);
    // L'icône décorative est partagée : FormError l'utilise, ErrorIcon la masque aux lecteurs d'écran.
    expect(source).toMatch(/<ErrorIcon \/>/);
    const icon = join(src, 'components/ui/ErrorIcon.tsx');
    expect(existsSync(icon)).toBe(true);
    expect(readFileSync(icon, 'utf8')).toMatch(/aria-hidden/);
  });
});

const VIEW_PREFERENCE = 'lib/view-preference.ts';

describe('Décision 10 · aucune donnée d’authentification dans le stockage du navigateur', () => {
  const files = walk(src).filter(isCode);
  it('le scan couvre des fichiers', () => {
    expect(files.length).toBeGreaterThan(10);
  });
  it.each([/localStorage/, /sessionStorage/, /document\.cookie/, /indexedDB/])(
    'aucune utilisation de %s',
    (pattern) => {
      for (const f of files) {
        // Exception unique et étroite (ADR 0013) : localStorage dans le module de préférence de vue.
        if (pattern.source === 'localStorage' && relative(src, f) === VIEW_PREFERENCE) continue;
        expect(readFileSync(f, 'utf8'), relative(src, f)).not.toMatch(pattern);
      }
    },
  );
  it('ADR 0013 : view-preference utilise la clé préfixée et aucun autre stockage', () => {
    const source = readFileSync(join(src, VIEW_PREFERENCE), 'utf8');
    expect(source).toContain("'numee.goals.view.'");
    for (const pattern of [/sessionStorage/, /document\.cookie/, /indexedDB/]) {
      expect(source).not.toMatch(pattern);
    }
  });
});

describe('Anti redirection ouverte : jamais de window.location ni de href sur la cible de retour', () => {
  it('RequireAuth, RedirectIfAuthenticated et pages d’auth n’utilisent pas window.location', () => {
    const files = [
      join(src, 'app/RequireAuth.tsx'),
      join(src, 'app/RedirectIfAuthenticated.tsx'),
      ...walk(join(src, 'pages/auth')).filter(isCode),
    ];
    for (const f of files) {
      expect(existsSync(f), relative(src, f)).toBe(true);
      expect(readFileSync(f, 'utf8'), relative(src, f)).not.toMatch(
        /window\.location|location\.(href|assign|replace)/,
      );
    }
  });
});
