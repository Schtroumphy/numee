import { z } from 'zod';

/** Bornes de l'authentification : source unique pour l'API et le front (ADR 0007 §8). */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;
export const EMAIL_MAX = 254;
export const NAME_MAX = 100;

const email = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "L'adresse e-mail est requise.")
  .max(EMAIL_MAX, "L'adresse e-mail est trop longue.")
  .pipe(z.email("L'adresse e-mail n'est pas valide."));

const signUpPassword = z
  .string()
  .min(PASSWORD_MIN, `Le mot de passe doit contenir au moins ${PASSWORD_MIN} caractères.`)
  .max(PASSWORD_MAX, `Le mot de passe ne doit pas dépasser ${PASSWORD_MAX} caractères.`);

/** Inscription : e-mail normalisé (trim + minuscules), nom facultatif. */
export const signUpSchema = z.object({
  email,
  password: signUpPassword,
  name: z
    .string()
    .trim()
    .min(1, 'Le nom ne peut pas être vide.')
    .max(NAME_MAX, 'Le nom est trop long.')
    .optional(),
});
export type SignUpInput = z.infer<typeof signUpSchema>;

/** Connexion : pas de règle de longueur minimale (message d'erreur générique côté API). */
export const signInSchema = z.object({
  email,
  password: z
    .string()
    .min(1, 'Le mot de passe est requis.')
    .max(PASSWORD_MAX, `Le mot de passe ne doit pas dépasser ${PASSWORD_MAX} caractères.`),
});
export type SignInInput = z.infer<typeof signInSchema>;

/** Utilisateur de la session tel que renvoyé au client (sans secret). */
export const sessionUserSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string().nullable().optional(),
});
export type SessionUserOutput = z.infer<typeof sessionUserSchema>;

/** Réponse de connexion et d'inscription : l'utilisateur public de la session. */
export const sessionResponseSchema = z.object({ user: sessionUserSchema });
export type SessionResponse = z.infer<typeof sessionResponseSchema>;

/** Réponse de `GET /auth/get-session` : la session, ou `null` sans session valide. */
export const sessionOrNullSchema = sessionResponseSchema.nullable();
export type SessionOrNull = z.infer<typeof sessionOrNullSchema>;

/** Réponse de `POST /auth/sign-out`. */
export const signOutResponseSchema = z.object({ success: z.literal(true) });
export type SignOutResponse = z.infer<typeof signOutResponseSchema>;
