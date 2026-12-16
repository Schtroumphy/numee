import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { fr } from './fr';
import { t } from './index';

function flatten(obj: unknown, prefix = ''): [string, unknown][] {
  if (typeof obj === 'object' && obj !== null) {
    return Object.entries(obj).flatMap(([k, v]) => flatten(v, prefix ? `${prefix}.${k}` : k));
  }
  return [[prefix, obj]];
}

const entries = flatten(fr);
const srcRoot = fileURLToPath(new URL('../', import.meta.url));

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const f = join(dir, n);
    return statSync(f).isDirectory() ? walk(f) : [f];
  });
}

describe('CA6 · module de textes fr.ts', () => {
  it('contient des textes', () => {
    expect(entries.length).toBeGreaterThan(10);
  });

  it('toutes les valeurs sont des chaînes non vides', () => {
    for (const [key, value] of entries) {
      expect(typeof value, key).toBe('string');
      expect((value as string).trim().length, key).toBeGreaterThan(0);
    }
  });

  it('contient les messages de la spec (apostrophe droite ou typographique)', () => {
    const norm = (v: unknown) => String(v).replace(/’/g, "'");
    const values = entries.map(([, v]) => norm(v));
    expect(values).toContain("Cette page n'existe pas.");
    expect(values).toContain('Cette section arrive bientôt.');
    expect(values).toContain('Rien à afficher pour le moment.');
    expect(values).toContain('Aller au contenu principal');
    expect(values).toContain("Retour à Aujourd'hui");
  });

  it('t(clé) retourne la valeur de fr.ts pour chaque clé', () => {
    for (const [key, value] of entries) {
      expect((t as (k: string) => string)(key), key).toBe(value);
    }
  });

  it('toute clé utilisée via t("...") dans le code existe dans fr.ts', () => {
    const known = new Set(entries.map(([k]) => k));
    const files = walk(srcRoot).filter((f) => /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f));
    const used: [string, string][] = [];
    for (const f of files) {
      for (const m of readFileSync(f, 'utf8').matchAll(/\bt\(\s*['"]([\w.]+)['"]/g)) {
        used.push([f, m[1] as string]);
      }
    }
    for (const [file, key] of used) expect(known.has(key), `${key} (${file})`).toBe(true);
  });
});
