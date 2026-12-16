import { hash, verify, type Algorithm } from '@node-rs/argon2';

/** Paramètres argon2id (ADR 0007 §2) : 19 Mio, 2 itérations, parallélisme 1. */
// `Algorithm` est un const enum ambiant (interdit avec verbatimModuleSyntax) : 2 = Argon2id.
const ARGON2ID = 2 as Algorithm;
const OPTIONS = { algorithm: ARGON2ID, memoryCost: 19456, timeCost: 2, parallelism: 1 };

/**
 * Hache un mot de passe en argon2id (sel aléatoire, format PHC). Better Auth rappelle ce hasher
 * pour un e-mail inconnu : le temps de réponse est égalisé sans vérification factice (CA5).
 */
export function hashPassword(password: string): Promise<string> {
  return hash(password, OPTIONS);
}

/** Vérifie un mot de passe ; renvoie `false` (sans lever) si le hash est invalide ou le mot de passe faux. */
export async function verifyPassword(input: { hash: string; password: string }): Promise<boolean> {
  try {
    return await verify(input.hash, input.password);
  } catch {
    return false;
  }
}
