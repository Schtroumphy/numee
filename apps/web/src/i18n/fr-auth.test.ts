import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { fr } from './fr';

function flatten(obj: unknown, prefix = ''): [string, unknown][] {
  if (typeof obj === 'object' && obj !== null) {
    return Object.entries(obj).flatMap(([k, v]) => flatten(v, prefix ? `${prefix}.${k}` : k));
  }
  return [[prefix, obj]];
}

const srcRoot = fileURLToPath(new URL('../', import.meta.url));
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const f = join(dir, n);
    return statSync(f).isDirectory() ? walk(f) : [f];
  });
}

const norm = (v: unknown) => String(v).replace(/’/g, "'");
const entries = flatten(fr);
const authEntries = entries.filter(([k]) => k.startsWith('auth.'));
const values = entries.map(([, v]) => norm(v));

describe('CA8 · textes d’authentification centralisés dans fr.ts', () => {
  it('le bloc auth existe, et toutes ses valeurs sont des chaînes non vides', () => {
    expect(authEntries.length).toBeGreaterThan(15);
    for (const [key, value] of authEntries) {
      expect(typeof value, key).toBe('string');
      expect((value as string).trim().length, key).toBeGreaterThan(0);
    }
  });

  it.each([
    'Nom (facultatif)',
    'E-mail',
    'Mot de passe',
    'Créer mon compte',
    'Se connecter',
    'Se déconnecter',
    'Afficher le mot de passe',
    'Masquer le mot de passe',
    'Connexion…',
    'Création…',
    'Chargement…',
    'Réessayer',
    'Connexion · Numee',
    'Inscription · Numee',
    'Pas encore de compte ?',
    'Déjà un compte ?',
    "S'inscrire",
    'Saisissez une adresse e-mail valide.',
    'Le mot de passe doit contenir entre 8 et 128 caractères.',
    'Le nom ne peut pas dépasser 100 caractères.',
    'Ce champ est obligatoire.',
  ])('contient le texte de la spec : %s', (text) => {
    expect(values.some((v) => v === text || v.includes(text))).toBe(true);
  });

  it.each([
    'E-mail ou mot de passe incorrect.',
    'Impossible de créer le compte avec ces informations.',
    'Données invalides.',
    'Trop de tentatives. Réessayez dans quelques instants.',
    'Une erreur est survenue.',
  ])('contient le message d’erreur exact : %s', (text) => {
    expect(values).toContain(text);
  });

  it('errors.generic existe et vaut « Une erreur est survenue. »', () => {
    expect((fr.errors as Record<string, string>).generic).toBe('Une erreur est survenue.');
  });

  it('aucun texte d’interface en dur dans les nouveaux fichiers (jsx sans littéral français évident)', () => {
    const dirs = ['pages/auth', 'components/ui'].map((d) => join(srcRoot, d));
    const files = dirs
      .flatMap((d) => {
        try {
          return walk(d);
        } catch {
          return [];
        }
      })
      .filter((f) => /\.tsx$/.test(f) && !/\.test\.tsx$/.test(f));
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      for (const text of [
        'Se connecter',
        'Créer mon compte',
        'Mot de passe',
        'Connexion…',
        'Création…',
      ]) {
        expect(src, `${f} contient « ${text} » en dur`).not.toContain(`'${text}'`);
        expect(src, `${f} contient « ${text} » en dur`).not.toContain(`>${text}<`);
      }
    }
  });

  it('chaque clé auth.* est utilisée par le code (pas de texte mort)', () => {
    const files = walk(srcRoot).filter(
      (f) =>
        /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f) && !f.endsWith(join('i18n', 'fr.ts')),
    );
    const code = files.map((f) => readFileSync(f, 'utf8')).join('\n');
    const unused = authEntries
      .map(([k]) => k)
      .filter((k) => {
        const leaf = k.split('.').pop() as string;
        // Clé complète littérale ou segment final cité (tables de mapping, clés dérivées).
        return (
          !code.includes(`'${k}'`) &&
          !code.includes(`"${k}"`) &&
          !new RegExp(`\\b${leaf}\\b`).test(code)
        );
      });
    expect(unused, `clés auth non utilisées : ${unused.join(', ')}`).toEqual([]);
  });
});
