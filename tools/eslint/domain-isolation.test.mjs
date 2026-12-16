// Preuve que la config domain-isolation (ADR 0010) échoue sur ce qui rompt la pureté du domaine.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';
import { domainIsolationConfig } from './domain-isolation.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const eslint = new ESLint({
  cwd: ROOT,
  overrideConfigFile: true,
  overrideConfig: [
    { files: ['**/*.ts'], languageOptions: { parser: tseslint.parser } },
    domainIsolationConfig,
  ],
});

const DOMAIN_FILE = 'packages/domain/src/load/x.ts';

async function lint(code, filePath = DOMAIN_FILE) {
  const [result] = await eslint.lintText(code, { filePath, warnIgnored: false });
  return result?.messages ?? [];
}

const ruleIds = (messages) => messages.map((m) => m.ruleId);

describe('domain-isolation : imports interdits', () => {
  it.each([
    ['@numee/db', "import x from '@numee/db';\nexport default x;"],
    ['@numee/shared', "import { y } from '@numee/shared';\nexport const z = y;"],
    ['zod', "import { z } from 'zod';\nexport const s = z;"],
    ['drizzle-orm', "import { sql } from 'drizzle-orm';\nexport const q = sql;"],
    [
      'drizzle-orm/pg-core',
      "import { pgTable } from 'drizzle-orm/pg-core';\nexport const t = pgTable;",
    ],
    ['node:fs', "import fs from 'node:fs';\nexport default fs;"],
    ['react', "import React from 'react';\nexport default React;"],
  ])('signale l’import de %s', async (_name, code) => {
    expect(ruleIds(await lint(code))).toContain('no-restricted-imports');
  });
});

describe('domain-isolation : globales et aléa interdits', () => {
  it.each([
    ['new Date()', 'export const a = new Date();', 'no-restricted-globals'],
    ['Date.now()', 'export const a = Date.now();', 'no-restricted-globals'],
    ['Intl', 'export const a = new Intl.DateTimeFormat();', 'no-restricted-globals'],
    ['performance', 'export const a = performance.now();', 'no-restricted-globals'],
    ['crypto', 'export const a = crypto.randomUUID();', 'no-restricted-globals'],
    ['process', 'export const a = process.env;', 'no-restricted-globals'],
    ['setTimeout', 'export const a = setTimeout(() => 1, 1);', 'no-restricted-globals'],
    ['setInterval', 'export const a = setInterval(() => 1, 1);', 'no-restricted-globals'],
    ['Math.random', 'export const a = Math.random();', 'no-restricted-syntax'],
  ])('signale %s', async (_name, code, ruleId) => {
    expect(ruleIds(await lint(code))).toContain(ruleId);
  });
});

describe('domain-isolation : code pur et exemptions', () => {
  it('laisse passer du code pur', async () => {
    const code = [
      "import { a } from './dates.js';",
      "import type { T } from './types.js';",
      'export const f = (n: number): number => Math.floor(n) + a;',
      'export type U = T;',
    ].join('\n');
    expect(await lint(code)).toEqual([]);
  });

  it('exempte les fichiers *.test.ts du domaine', async () => {
    const code = "import { z } from 'zod';\nexport const a = [new Date(), Math.random(), z];";
    expect(await lint(code, 'packages/domain/src/load/x.test.ts')).toEqual([]);
  });

  it('ne touche pas les autres paquets', async () => {
    const code = "import { z } from 'zod';\nexport const a = [new Date(), Math.random(), z];";
    expect(await lint(code, 'packages/shared/src/x.ts')).toEqual([]);
  });
});
