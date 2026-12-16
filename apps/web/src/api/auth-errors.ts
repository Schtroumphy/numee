import { t } from '../i18n';
import { ApiRequestError } from './client';

export type AuthContext = 'signIn' | 'signUp';

/**
 * Message français d'une erreur d'authentification : le `code` de l'API est le contrat
 * (jamais le texte serveur). Aucun détail technique, aucune distinction compte inexistant / mot de passe faux.
 */
export function authErrorMessage(error: unknown, context: AuthContext): string {
  if (!(error instanceof ApiRequestError)) return t('errors.generic');
  switch (error.code) {
    case 'invalid_credentials':
      return t('auth.errors.invalidCredentials');
    case 'sign_up_refused':
      return t('auth.errors.signUpRefused');
    case 'validation_error':
      return t('auth.errors.validation');
    case 'too_many_requests':
      return tooManyRequests(error.retryAfterSeconds);
    case 'internal_error':
      return t('errors.generic');
    default:
      break;
  }
  if (error.status === 429) return tooManyRequests(error.retryAfterSeconds);
  if (error.status === 401) {
    return context === 'signIn' ? t('auth.errors.invalidCredentials') : t('errors.generic');
  }
  if (error.status === 400) return t('auth.errors.validation');
  return t('errors.generic');
}

function tooManyRequests(seconds: number | null): string {
  if (seconds === null || seconds <= 0) return t('auth.errors.tooManyRequests');
  return t('auth.errors.tooManyRequestsDelay').replace('{seconds}', String(seconds));
}
