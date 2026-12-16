import { signInSchema, signUpSchema, type SignInInput, type SignUpInput } from '@numee/shared';
import { t, type MessageKey } from '../../i18n';

export type AuthField = 'name' | 'email' | 'password';

export interface AuthValues {
  readonly name: string;
  readonly email: string;
  readonly password: string;
}

export type FieldErrors = Partial<Record<AuthField, string>>;

/** Ordre d'affichage : le focus va au premier champ en erreur dans cet ordre. */
const FIELD_ORDER: readonly AuthField[] = ['name', 'email', 'password'];

/**
 * Clé de texte pour un code d'issue Zod sur un champ. Seul le code est exploité : le texte affiché
 * vient de `fr.ts`, pas des messages Zod partagés (ADR 0008 §7). Code inconnu : message générique.
 */
export function validationMessageKey(field: AuthField, code: string): MessageKey {
  if (field === 'email')
    return code === 'too_small' ? 'auth.validation.required' : 'auth.validation.emailInvalid';
  if (field === 'password') {
    return code === 'too_small' || code === 'too_big'
      ? 'auth.validation.passwordLength'
      : 'auth.validation.invalid';
  }
  return code === 'too_big' ? 'auth.validation.nameTooLong' : 'auth.validation.invalid';
}

export type ValidationResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly errors: FieldErrors; readonly firstField: AuthField };

function failure<T>(errors: FieldErrors): ValidationResult<T> {
  const firstField = FIELD_ORDER.find((field) => errors[field] !== undefined) ?? 'email';
  return { ok: false, errors, firstField };
}

function collect(
  issues: readonly { path: readonly PropertyKey[]; code: string }[],
  required: FieldErrors,
): FieldErrors {
  const errors: FieldErrors = { ...required };
  for (const issue of issues) {
    const field = issue.path[0];
    if (field !== 'name' && field !== 'email' && field !== 'password') continue;
    errors[field] ??= t(validationMessageKey(field, issue.code));
  }
  return errors;
}

function requiredErrors(values: AuthValues): FieldErrors {
  const errors: FieldErrors = {};
  if (values.email.trim() === '') errors.email = t('auth.validation.required');
  if (values.password === '') errors.password = t('auth.validation.required');
  return errors;
}

/** Validation locale de la connexion (schéma partagé), sans appel réseau. */
export function validateSignIn(values: AuthValues): ValidationResult<SignInInput> {
  const required = requiredErrors(values);
  const parsed = signInSchema.safeParse({ email: values.email, password: values.password });
  if (parsed.success && Object.keys(required).length === 0) return { ok: true, data: parsed.data };
  return failure(collect(parsed.success ? [] : parsed.error.issues, required));
}

/** Validation locale de l'inscription (schéma partagé) ; un nom vide est omis. */
export function validateSignUp(values: AuthValues): ValidationResult<SignUpInput> {
  const required = requiredErrors(values);
  const name = values.name.trim();
  const parsed = signUpSchema.safeParse({
    email: values.email,
    password: values.password,
    ...(name === '' ? {} : { name: values.name }),
  });
  if (parsed.success && Object.keys(required).length === 0) return { ok: true, data: parsed.data };
  return failure(collect(parsed.success ? [] : parsed.error.issues, required));
}
