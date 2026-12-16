import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';
import { MESSAGES } from './messages';

const BASE = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/numee',
  BETTER_AUTH_SECRET: 'x'.repeat(40),
  BETTER_AUTH_URL: 'http://localhost:5173',
};
const BASE_DIR = path.resolve('/srv/numee-repo');

describe('UPLOADS_DIR (CA8)', () => {
  it('CA8 · absent : défaut ./uploads résolu depuis baseDir', () => {
    expect(parseEnv(BASE, { baseDir: BASE_DIR }).UPLOADS_DIR).toBe(path.join(BASE_DIR, 'uploads'));
  });

  it('CA8 · vide ou espaces : même défaut', () => {
    expect(parseEnv({ ...BASE, UPLOADS_DIR: '' }, { baseDir: BASE_DIR }).UPLOADS_DIR).toBe(
      path.join(BASE_DIR, 'uploads'),
    );
    expect(parseEnv({ ...BASE, UPLOADS_DIR: '   ' }, { baseDir: BASE_DIR }).UPLOADS_DIR).toBe(
      path.join(BASE_DIR, 'uploads'),
    );
  });

  it('CA8 · sans baseDir : le défaut est absolu et part de la racine du dépôt', () => {
    const dir = parseEnv(BASE).UPLOADS_DIR;
    expect(path.isAbsolute(dir)).toBe(true);
    expect(path.basename(dir)).toBe('uploads');
    expect(existsSync(path.join(path.dirname(dir), 'pnpm-workspace.yaml'))).toBe(true);
  });

  it('CA8 · relatif : résolu depuis baseDir', () => {
    expect(
      parseEnv({ ...BASE, UPLOADS_DIR: './data/img' }, { baseDir: BASE_DIR }).UPLOADS_DIR,
    ).toBe(path.join(BASE_DIR, 'data', 'img'));
    expect(parseEnv({ ...BASE, UPLOADS_DIR: 'media' }, { baseDir: BASE_DIR }).UPLOADS_DIR).toBe(
      path.join(BASE_DIR, 'media'),
    );
  });

  it('CA8 · absolu : conservé', () => {
    expect(
      parseEnv({ ...BASE, UPLOADS_DIR: '/var/lib/numee/uploads' }, { baseDir: BASE_DIR })
        .UPLOADS_DIR,
    ).toBe(path.resolve('/var/lib/numee/uploads'));
  });

  it('CA8 · la valeur est rognée', () => {
    expect(
      parseEnv({ ...BASE, UPLOADS_DIR: '  /var/uploads  ' }, { baseDir: BASE_DIR }).UPLOADS_DIR,
    ).toBe(path.resolve('/var/uploads'));
  });

  it('CA8 · octet nul refusé avec le message français', () => {
    expect(() =>
      parseEnv({ ...BASE, UPLOADS_DIR: '/var/up\0loads' }, { baseDir: BASE_DIR }),
    ).toThrow(MESSAGES.invalidUploadsDir);
  });

  it('CA8 · production : chemin relatif refusé, message nommant UPLOADS_DIR', () => {
    const env = { ...BASE, NODE_ENV: 'production', UPLOADS_DIR: './uploads' };
    expect(() => parseEnv(env, { baseDir: BASE_DIR })).toThrow(/UPLOADS_DIR/);
    expect(() => parseEnv(env, { baseDir: BASE_DIR })).toThrow(MESSAGES.invalidUploadsDir);
  });

  it.each([undefined, '', '   '])(
    'CA8 · production : UPLOADS_DIR absente (%j) → message « variable absente » distinct',
    (value) => {
      const env = { ...BASE, NODE_ENV: 'production', UPLOADS_DIR: value };
      expect(() => parseEnv(env, { baseDir: BASE_DIR })).toThrow(MESSAGES.missingUploadsDir);
      expect(() => parseEnv(env, { baseDir: BASE_DIR })).not.toThrow(MESSAGES.invalidUploadsDir);
    },
  );

  it('CA8 · hors production : UPLOADS_DIR absente reste acceptée (défaut ./uploads)', () => {
    expect(() =>
      parseEnv({ ...BASE, NODE_ENV: 'development' }, { baseDir: BASE_DIR }),
    ).not.toThrow();
  });

  it('CA8 · production : chemin absolu accepté', () => {
    const env = parseEnv(
      { ...BASE, NODE_ENV: 'production', UPLOADS_DIR: '/data/uploads' },
      { baseDir: BASE_DIR },
    );
    expect(env.UPLOADS_DIR).toBe(path.resolve('/data/uploads'));
  });

  it('CA8 · les messages du plan', () => {
    expect(MESSAGES.invalidUploadsDir).toBe(
      'UPLOADS_DIR doit être un chemin de dossier valide (absolu en production).',
    );
    expect(MESSAGES.uploadsDirNotWritable).toBe(
      "Le dossier d'uploads n'est pas accessible en écriture.",
    );
    expect(MESSAGES.invalidImagePath).toBe("Chemin d'image invalide.");
  });
});
