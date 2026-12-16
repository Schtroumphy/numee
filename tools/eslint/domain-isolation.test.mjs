// Preuve que la config domain-isolation (ADR 0010) échoue sur ce qui rompt la pureté du domaine.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';
import { domainIsolationConfigs } from './domain-isolation.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const eslint = new ESLint({
  cwd: ROOT,
  overrideConfigFile: true,
  overrideConfig: [
    { files: ['**/*.{ts,mts,cts}'], languageOptions: { parser: tseslint.parser } },
    ...domainIsolationConfigs,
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
    ['react', "import React from 'react';\nexport default React;"],
    ['react-router', "import { Link } from 'react-router';\nexport default Link;"],
    [
      '@tanstack/react-query',
      "import { useQuery } from '@tanstack/react-query';\nexport default useQuery;",
    ],
  ])('signale l’import de %s (bibliothèque ou paquet)', async (_name, code) => {
    expect(ruleIds(await lint(code))).toContain('no-restricted-imports');
  });

  it.each([
    ['node:fs', "import fs from 'node:fs';\nexport default fs;"],
    ['fs', "import fs from 'fs';\nexport default fs;"],
    ['path', "import path from 'path';\nexport default path;"],
    ['crypto', "import crypto from 'crypto';\nexport default crypto;"],
    ['os', "import os from 'os';\nexport default os;"],
    ['child_process', "import cp from 'child_process';\nexport default cp;"],
    ['http', "import http from 'http';\nexport default http;"],
    ['https', "import https from 'https';\nexport default https;"],
    ['net', "import net from 'net';\nexport default net;"],
    ['stream', "import stream from 'stream';\nexport default stream;"],
    ['url', "import url from 'url';\nexport default url;"],
    ['util', "import util from 'util';\nexport default util;"],
    ['worker_threads', "import w from 'worker_threads';\nexport default w;"],
    ['fs/promises', "import fsp from 'fs/promises';\nexport default fsp;"],
  ])('signale l’import du builtin Node %s (avec ou sans préfixe)', async (_name, code) => {
    expect(ruleIds(await lint(code))).toContain('no-restricted-imports');
  });

  it.each([
    ['fastify', "import Fastify from 'fastify';\nexport default Fastify;"],
    ['@fastify/cors', "import cors from '@fastify/cors';\nexport default cors;"],
    ['better-auth', "import { betterAuth } from 'better-auth';\nexport default betterAuth;"],
    ['vite', "import { defineConfig } from 'vite';\nexport default defineConfig;"],
    ['pg', "import pg from 'pg';\nexport default pg;"],
    ['postgres', "import postgres from 'postgres';\nexport default postgres;"],
  ])('signale l’import serveur/outil %s', async (_name, code) => {
    expect(ruleIds(await lint(code))).toContain('no-restricted-imports');
  });

  it.each([
    [
      '../../../shared/src/x.js',
      "import { a } from '../../../shared/src/x.js';\nexport const b = a;",
    ],
    [
      './../../../shared/src/x.js',
      "import { a } from './../../../shared/src/x.js';\nexport const b = a;",
    ],
    [
      './x/../../../../shared/src/x.js',
      "import { a } from './x/../../../../shared/src/x.js';\nexport const b = a;",
    ],
    ['../../db/src/x.js', "import { a } from '../../db/src/x.js';\nexport const b = a;"],
    ['…/apps/web', "import { a } from '../../../../apps/web/src/x.js';\nexport const b = a;"],
    [
      '…/packages/shared',
      "import { a } from '../../../packages/shared/src/x.js';\nexport const b = a;",
    ],
  ])('signale l’import relatif sortant %s', async (_name, code) => {
    expect(ruleIds(await lint(code))).toContain('domain-isolation/no-escaping-relative-import');
  });

  it('signale un import relatif sortant depuis un fichier à la racine de src/', async () => {
    const code = "import { a } from '../../shared/src/x.js';\nexport const b = a;";
    expect(ruleIds(await lint(code, 'packages/domain/src/y.ts'))).toContain(
      'domain-isolation/no-escaping-relative-import',
    );
  });

  it.each([
    ['export from', "export { a } from '../../../shared/src/x.js';"],
    ['export *', "export * from '../../../shared/src/x.js';"],
    ['import()', "export const a = import('../../../shared/src/x.js');"],
    ['require', "export const a = require('../../../shared/src/x.js');"],
    ['import type', "import type { A } from '../../../shared/src/x.js';\nexport type B = A;"],
  ])('signale la sortie de src/ par %s', async (_name, code) => {
    expect(ruleIds(await lint(code))).toContain('domain-isolation/no-escaping-relative-import');
  });

  it('signale une sortie à profondeur 4', async () => {
    const code = "import { a } from '../../../../../shared/src/x.js';\nexport const b = a;";
    expect(ruleIds(await lint(code, 'packages/domain/src/a/b/c/d.ts'))).toContain(
      'domain-isolation/no-escaping-relative-import',
    );
  });

  it('autorise un chemin avec .. qui reste dans src/', async () => {
    const code =
      "import { a } from './a/../dates.js';\nimport { b } from './a/b/../../../settings.js';\nexport const c = [a, b];";
    expect(await lint(code)).toEqual([]);
  });

  it('autorise ../../../settings.js depuis src/a/b/c/', async () => {
    const code = "import { a } from '../../../settings.js';\nexport const b = a;";
    expect(await lint(code, 'packages/domain/src/a/b/c/d.ts')).toEqual([]);
  });

  it.each(['packages', 'apps'])('autorise un sous-dossier interne nommé %s', async (name) => {
    const code = `import { a } from './${name}/x.js';\nimport { b } from '../${name}/y.js';\nexport const c = [a, b];`;
    expect(await lint(code)).toEqual([]);
  });

  it('autorise les imports relatifs internes au domaine', async () => {
    const code = [
      "import { a } from './dates.js';",
      "import { b } from '../settings.js';",
      "import { c } from './pg/x.js';",
      'export const d = [a, b, c];',
    ].join('\n');
    expect(await lint(code)).toEqual([]);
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
    ['Temporal', 'export const a = Temporal.Now.instant();', 'no-restricted-globals'],
    ['fetch', "export const a = fetch('x');", 'no-restricted-globals'],
    ['setImmediate', 'export const a = setImmediate(() => 1);', 'no-restricted-globals'],
    ['queueMicrotask', 'export const a = queueMicrotask(() => 1);', 'no-restricted-globals'],
    ['structuredClone', 'export const a = structuredClone({});', 'no-restricted-globals'],
    ['require', "export const a = require('fs');", 'no-restricted-globals'],
    ['globalThis.Date', 'export const a = new globalThis.Date();', 'no-restricted-globals'],
    ['globalThis.Date.now', 'export const a = globalThis.Date.now();', 'no-restricted-globals'],
    ['globalThis.Intl', 'export const a = globalThis.Intl;', 'no-restricted-globals'],
    ['window', 'export const a = window.Date;', 'no-restricted-globals'],
    ['self', 'export const a = self.Date;', 'no-restricted-globals'],
    ['global', 'export const a = global.Date;', 'no-restricted-globals'],
    ['Math.random', 'export const a = Math.random();', 'no-restricted-syntax'],
    ["Math['random']", "export const a = Math['random']();", 'no-restricted-syntax'],
    [
      'Math[calculé]',
      "const k = 'ran' + 'dom';\nexport const a = Math[k]();",
      'no-restricted-syntax',
    ],
    [
      'destructuration',
      'const { random } = Math;\nexport const a = random();',
      'no-restricted-syntax',
    ],
    ['alias de Math', 'const M = Math;\nexport const a = M.floor(1);', 'no-restricted-syntax'],
    ['import()', "export const a = import('fs');", 'no-restricted-syntax'],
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

  it.each([
    ['obj.Math', 'export const a = { Math: 1 }.Math;'],
    ['propriété Math', 'const o = { Math: 1 };\nexport const a = o.Math;'],
    ['clé { Math: 1 }', 'export const a = { Math: 1 };'],
  ])('ne signale pas %s (pas une référence de variable)', async (_name, code) => {
    expect(await lint(code)).toEqual([]);
  });

  it.each(['mts', 'cts', 'js', 'mjs', 'cjs', 'tsx'])('couvre les fichiers .%s', async (ext) => {
    const code = ext === 'cjs' ? 'module.exports = new Date();' : 'export const a = new Date();';
    expect(ruleIds(await lint(code, `packages/domain/src/load/x.${ext}`))).toContain(
      'no-restricted-globals',
    );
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
