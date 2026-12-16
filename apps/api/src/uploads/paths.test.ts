import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { MESSAGES } from '../messages.js';
import {
  UPLOAD_PATH_MAX_LENGTH,
  UPLOAD_PATH_PATTERN,
  UnsafeUploadPathError,
  isPathInside,
  isSafeUploadRelativePath,
  resolveUploadPath,
} from './paths.js';

const ROOT = path.resolve('/srv/numee/uploads');

const REFUSES: Array<[string, unknown]> = [
  ['chaîne vide', ''],
  ['absolu', '/etc/passwd'],
  ['absolu simple', '/abs'],
  ['lecteur Windows antislash', 'C:\\x'],
  ['lecteur Windows slash', 'C:/x'],
  ['deux-points', 'C:x'],
  ['UNC', '\\\\srv\\x'],
  ['antislash', 'a\\b'],
  ['..', '..'],
  ['../x', '../x'],
  ['a/../b', 'a/../b'],
  ['a/..', 'a/..'],
  ['a/./b', 'a/./b'],
  ['./a', './a'],
  ['a//b', 'a//b'],
  ['a/', 'a/'],
  ['.hidden', '.hidden'],
  ['a/.b', 'a/.b'],
  ['a.', 'a.'],
  ['a..b', 'a..b'],
  ['%2e%2e/x', '%2e%2e/x'],
  ['..%2fx', '..%2fx'],
  ['%2e', 'a%2e'],
  ['a%00b', 'a%00b'],
  ['octet nul', 'a\0b'],
  ['octet nul final', 'a.png\0'],
  ['espace', 'a b'],
  ['espace en tête', ' a'],
  ['retour à la ligne', 'a\n'],
  ['tabulation', 'a\tb'],
  ['Unicode', 'é.png'],
  ['emoji', 'a/🌿.png'],
  ['U+2025', 'a\u2025/b'],
  ['U+FF0E', '\uFF0E\uFF0E/x'],
  ['U+FF0F (barre pleine chasse)', 'a\uFF0Fb'],
  ['256 caractères', 'a'.repeat(256)],
  ['non-chaîne : nombre', 42],
  ['non-chaîne : null', null],
  ['non-chaîne : undefined', undefined],
  ['non-chaîne : objet', {}],
  ['non-chaîne : tableau', ['a']],
];

const ACCEPTES = ['u1/g1-abc.png', 'a/b.c.d', 'a', 'A_b-9', 'u/g-1.png', 'a'.repeat(255)];

describe('constantes', () => {
  it('CA8 · longueur maximale 255', () => {
    expect(UPLOAD_PATH_MAX_LENGTH).toBe(255);
  });

  it('CA8 · le motif accepte et refuse les mêmes chaînes que la fonction', () => {
    expect(UPLOAD_PATH_PATTERN.test('u1/g1-abc.png')).toBe(true);
    expect(UPLOAD_PATH_PATTERN.test('../x')).toBe(false);
  });
});

describe('isSafeUploadRelativePath', () => {
  it.each(REFUSES)('CA8 · refuse : %s', (_label, value) => {
    expect(isSafeUploadRelativePath(value)).toBe(false);
  });

  it.each(ACCEPTES)('CA8 · accepte : %s', (value) => {
    expect(isSafeUploadRelativePath(value)).toBe(true);
  });

  it('CA8 · 255 caractères acceptés, 256 refusés', () => {
    expect(isSafeUploadRelativePath('a'.repeat(UPLOAD_PATH_MAX_LENGTH))).toBe(true);
    expect(isSafeUploadRelativePath('a'.repeat(UPLOAD_PATH_MAX_LENGTH + 1))).toBe(false);
  });

  it('CA8 · 255 caractères avec séparateurs acceptés', () => {
    const value = `${'a'.repeat(127)}/${'b'.repeat(127)}`;
    expect(value).toHaveLength(255);
    expect(isSafeUploadRelativePath(value)).toBe(true);
  });
});

describe('resolveUploadPath', () => {
  it('CA8 · résout un chemin sûr sous la racine', () => {
    const resolved = resolveUploadPath(ROOT, 'u1/g1-abc.png');
    expect(resolved).toBe(path.join(ROOT, 'u1', 'g1-abc.png'));
    expect(resolved.startsWith(ROOT + path.sep)).toBe(true);
  });

  it('CA8 · un seul segment est résolu sous la racine', () => {
    expect(resolveUploadPath(ROOT, 'a.png')).toBe(path.join(ROOT, 'a.png'));
  });

  it.each(REFUSES.filter(([, v]) => typeof v === 'string'))(
    'CA8 · lève UnsafeUploadPathError : %s',
    (_label, value) => {
      expect(() => resolveUploadPath(ROOT, value as string)).toThrow(UnsafeUploadPathError);
    },
  );

  it("CA8 · l'erreur porte le message français et un nom stable", () => {
    try {
      resolveUploadPath(ROOT, '../x');
      expect.unreachable('devait lever');
    } catch (error) {
      expect(error).toBeInstanceOf(UnsafeUploadPathError);
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).name).toBe('UnsafeUploadPathError');
      expect((error as Error).message).toBe("Chemin d'image invalide.");
      expect((error as Error).message).toBe(MESSAGES.invalidImagePath);
    }
  });

  it('CA8 · une racine relative lève TypeError', () => {
    expect(() => resolveUploadPath('uploads', 'a.png')).toThrow(TypeError);
    expect(() => resolveUploadPath('./uploads', 'a.png')).toThrow(TypeError);
    expect(() => resolveUploadPath('', 'a.png')).toThrow(TypeError);
  });

  it("CA8 · le résultat ne sort jamais de la racine, quelle que soit l'entrée acceptée", () => {
    for (const value of ACCEPTES) {
      expect(resolveUploadPath(ROOT, value).startsWith(ROOT + path.sep)).toBe(true);
    }
  });
});

describe('isPathInside et racine particulière', () => {
  it('CA8 · la racine / fonctionne (le test startsWith(base + sep) la refusait)', () => {
    expect(resolveUploadPath(path.parse(process.cwd()).root, 'a.png')).toBe(
      path.join(path.parse(process.cwd()).root, 'a.png'),
    );
  });

  it('CA8 · un dossier frère au préfixe commun est dehors', () => {
    const base = path.resolve('/uploads');
    expect(isPathInside(base, path.resolve('/uploads-evil/x.png'))).toBe(false);
    expect(isPathInside(base, path.resolve('/uploads/x.png'))).toBe(true);
    expect(isPathInside(base, path.resolve('/uploads/a/b/x.png'))).toBe(true);
  });

  it('CA8 · la racine elle-même, un parent ou un autre dossier sont dehors', () => {
    const base = path.resolve('/srv/uploads');
    expect(isPathInside(base, base)).toBe(false);
    expect(isPathInside(base, path.resolve('/srv'))).toBe(false);
    expect(isPathInside(base, path.resolve('/srv/uploads/../x'))).toBe(false);
    expect(isPathInside(path.resolve('/'), path.resolve('/a'))).toBe(true);
  });

  it('CA8 · un nom commençant par deux points reste dedans', () => {
    // Impossible via la grammaire, mais isPathInside ne doit pas confondre `..x` et `..`.
    const base = path.resolve('/srv/uploads');
    expect(isPathInside(base, path.join(base, '..x'))).toBe(true);
  });
});
