import { describe, expect, it } from 'vitest';
import {
  EMAIL_MAX,
  NAME_MAX,
  PASSWORD_MAX,
  PASSWORD_MIN,
  signInSchema,
  signUpSchema,
} from './auth';

const ok = { email: 'alice@example.test', password: 'motdepasse-solide', name: 'Alice' };

function fieldsOf(result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) {
  return (result.error?.issues ?? []).map((i) => i.path.map(String).join('.'));
}

describe('bornes partagées', () => {
  it('CA6 · bornes de la spec : mot de passe 8-128, e-mail 254, nom 100', () => {
    expect(PASSWORD_MIN).toBe(8);
    expect(PASSWORD_MAX).toBe(128);
    expect(EMAIL_MAX).toBe(254);
    expect(NAME_MAX).toBe(100);
  });
});

describe('signUpSchema', () => {
  it('CA1 · accepte une inscription valide', () => {
    expect(signUpSchema.safeParse(ok).success).toBe(true);
  });

  it('CA6 · e-mail normalisé : espaces retirés et minuscules', () => {
    const r = signUpSchema.parse({ ...ok, email: '  Alice@Example.TEST ' });
    expect(r.email).toBe('alice@example.test');
  });

  it('CA6 · le nom est facultatif', () => {
    const sansNom: Record<string, unknown> = { ...ok };
    delete sansNom['name'];
    expect(signUpSchema.safeParse(sansNom).success).toBe(true);
  });

  it.each(['pas-un-email', '', 'a@', '@b.fr', 'a b@c.fr'])(
    'CA6 · e-mail invalide « %s »',
    (email) => {
      const r = signUpSchema.safeParse({ ...ok, email });
      expect(r.success).toBe(false);
      expect(fieldsOf(r)).toContain('email');
    },
  );

  it('CA6 · e-mail de plus de 254 caractères refusé', () => {
    const long = `${'a'.repeat(250)}@b.fr`;
    expect(long.length).toBeGreaterThan(EMAIL_MAX);
    expect(fieldsOf(signUpSchema.safeParse({ ...ok, email: long }))).toContain('email');
  });

  it('CA6 · mot de passe : 7 refusé, 8 accepté, 128 accepté, 129 refusé', () => {
    const pw = (n: number) => signUpSchema.safeParse({ ...ok, password: 'x'.repeat(n) });
    expect(pw(PASSWORD_MIN - 1).success).toBe(false);
    expect(fieldsOf(pw(PASSWORD_MIN - 1))).toContain('password');
    expect(pw(PASSWORD_MIN).success).toBe(true);
    expect(pw(PASSWORD_MAX).success).toBe(true);
    expect(pw(PASSWORD_MAX + 1).success).toBe(false);
    expect(fieldsOf(pw(PASSWORD_MAX + 1))).toContain('password');
  });

  it('CA6 · aucune règle de composition (que des chiffres, que des minuscules)', () => {
    expect(signUpSchema.safeParse({ ...ok, password: '12345678' }).success).toBe(true);
    expect(signUpSchema.safeParse({ ...ok, password: 'abcdefgh' }).success).toBe(true);
  });

  it('CA6 · nom : 100 accepté, 101 refusé, vide refusé', () => {
    expect(signUpSchema.safeParse({ ...ok, name: 'n'.repeat(NAME_MAX) }).success).toBe(true);
    expect(fieldsOf(signUpSchema.safeParse({ ...ok, name: 'n'.repeat(NAME_MAX + 1) }))).toContain(
      'name',
    );
    expect(fieldsOf(signUpSchema.safeParse({ ...ok, name: '' }))).toContain('name');
  });

  it('CA6 · champs obligatoires absents', () => {
    const r = signUpSchema.safeParse({});
    expect(r.success).toBe(false);
    expect(fieldsOf(r)).toEqual(expect.arrayContaining(['email', 'password']));
  });

  it('CA6 · messages d’erreur en français (pas de message Zod anglais par défaut)', () => {
    const r = signUpSchema.safeParse({ email: 'x', password: 'y', name: '' });
    expect(r.success).toBe(false);
    const messages = (r.error?.issues ?? []).map((i) => i.message);
    expect(messages.length).toBeGreaterThanOrEqual(3);
    for (const m of messages) {
      expect(m).not.toMatch(/^Invalid|^Too (small|big)|expected|Required/i);
      expect(m.trim()).not.toBe('');
    }
  });
});

describe('signInSchema', () => {
  it('CA4 · accepte e-mail et mot de passe, e-mail normalisé', () => {
    const r = signInSchema.parse({ email: ' Alice@Example.test ', password: 'quelconque' });
    expect(r.email).toBe('alice@example.test');
  });

  it('CA5 · mot de passe vide ou e-mail mal formé refusés', () => {
    expect(
      fieldsOf(signInSchema.safeParse({ email: 'alice@example.test', password: '' })),
    ).toContain('password');
    expect(fieldsOf(signInSchema.safeParse({ email: 'nope', password: 'x' }))).toContain('email');
  });

  it('CA5 · pas de borne minimale de mot de passe à la connexion (message générique côté API)', () => {
    expect(signInSchema.safeParse({ email: 'alice@example.test', password: 'court' }).success).toBe(
      true,
    );
  });
});
