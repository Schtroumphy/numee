import { useRef, useState, type ChangeEvent, type FormEvent, type RefObject } from 'react';
import { useSignIn, useSignUp } from '../../api/auth';
import { authErrorMessage } from '../../api/auth-errors';
import {
  validateSignIn,
  validateSignUp,
  type AuthField,
  type AuthValues,
  type FieldErrors,
} from './validation';

export type AuthMode = 'signIn' | 'signUp';

const EMPTY: AuthValues = { name: '', email: '', password: '' };

export interface AuthForm {
  readonly values: AuthValues;
  readonly errors: FieldErrors;
  readonly formError: string | null;
  readonly pending: boolean;
  readonly refs: Record<AuthField, RefObject<HTMLInputElement | null>>;
  readonly onChange: (field: AuthField) => (event: ChangeEvent<HTMLInputElement>) => void;
  readonly onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

/**
 * État d'un formulaire d'authentification : validation locale (focus sur le premier champ en erreur),
 * anti double envoi, mot de passe vidé et e-mail conservé sur erreur de l'API. Le succès met la
 * session en cache ; la garde `RedirectIfAuthenticated` effectue la navigation.
 */
export function useAuthForm(mode: AuthMode): AuthForm {
  const [values, setValues] = useState<AuthValues>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  const signIn = useSignIn();
  const signUp = useSignUp();
  const refs: AuthForm['refs'] = {
    name: useRef<HTMLInputElement>(null),
    email: useRef<HTMLInputElement>(null),
    password: useRef<HTMLInputElement>(null),
  };

  const onChange = (field: AuthField) => (event: ChangeEvent<HTMLInputElement>) => {
    const { value } = event.target;
    setValues((current) => ({ ...current, [field]: value }));
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting.current) return;
    setFormError(null);

    const fail = (result: { errors: FieldErrors; firstField: AuthField }) => {
      setErrors(result.errors);
      refs[result.firstField].current?.focus();
    };
    let send: () => Promise<unknown>;
    if (mode === 'signIn') {
      const result = validateSignIn(values);
      if (!result.ok) return fail(result);
      send = () => signIn.mutateAsync(result.data);
    } else {
      const result = validateSignUp(values);
      if (!result.ok) return fail(result);
      send = () => signUp.mutateAsync(result.data);
    }
    setErrors({});

    submitting.current = true;
    setPending(true);
    send()
      .catch((error: unknown) => {
        setFormError(authErrorMessage(error, mode));
        setValues((current) => ({ ...current, password: '' }));
        refs.password.current?.focus();
      })
      .finally(() => {
        submitting.current = false;
        setPending(false);
      });
  };

  return { values, errors, formError, pending, refs, onChange, onSubmit };
}
