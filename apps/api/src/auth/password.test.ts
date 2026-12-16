import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './password';

describe('hachage argon2id', () => {
  it('CA3 · le hash est argon2id et ne contient pas le mot de passe', async () => {
    const hash = await hashPassword('motdepasse-solide');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(hash).not.toContain('motdepasse-solide');
  });

  it('CA3 · sels distincts : deux hash du même mot de passe diffèrent', async () => {
    const [a, b] = await Promise.all([
      hashPassword('identique-123'),
      hashPassword('identique-123'),
    ]);
    expect(a).not.toBe(b);
  });

  it('CA4 · vérifie le bon mot de passe', async () => {
    const hash = await hashPassword('motdepasse-solide');
    await expect(verifyPassword({ hash, password: 'motdepasse-solide' })).resolves.toBe(true);
  });

  it('CA5 · refuse un mauvais mot de passe', async () => {
    const hash = await hashPassword('motdepasse-solide');
    await expect(verifyPassword({ hash, password: 'autre-mot-de-passe' })).resolves.toBe(false);
  });

  it('CA5 · mot de passe vide refusé sans lever', async () => {
    const hash = await hashPassword('motdepasse-solide');
    await expect(verifyPassword({ hash, password: '' })).resolves.toBe(false);
  });

  it('CA3 · supporte les caractères non ASCII', async () => {
    const hash = await hashPassword('mdp-éàü-日本語-🔐');
    await expect(verifyPassword({ hash, password: 'mdp-éàü-日本語-🔐' })).resolves.toBe(true);
    await expect(verifyPassword({ hash, password: 'mdp-eau-日本語-🔐' })).resolves.toBe(false);
  });
});
