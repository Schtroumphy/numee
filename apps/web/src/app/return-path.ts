import { HOME_PATH, LOGIN_PATH, SIGN_UP_PATH } from './routes';

const BASE = 'http://numee.invalid';
// eslint-disable-next-line no-control-regex -- détecte volontairement les caractères de contrôle
const CONTROL_OR_SPACE = /[\u0000- \u007f]/;

/**
 * Cible de retour après connexion : n'accepte qu'une adresse interne à l'application
 * (anti-redirection ouverte). Toute valeur douteuse retombe sur l'accueil.
 */
export function safeReturnPath(raw: string | null | undefined): string {
  if (typeof raw !== 'string' || raw === '') return HOME_PATH;
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return HOME_PATH;
  if (CONTROL_OR_SPACE.test(raw)) return HOME_PATH;
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return HOME_PATH;
  }
  if (decoded.startsWith('//') || decoded.includes('\\') || CONTROL_OR_SPACE.test(decoded)) {
    return HOME_PATH;
  }
  let url: URL;
  try {
    url = new URL(raw, BASE);
  } catch {
    return HOME_PATH;
  }
  if (url.origin !== BASE) return HOME_PATH;
  // Normalisée (ex. `/..//x` devient `//x`) : ne doit jamais redevenir une adresse « protocole relatif ».
  if (url.pathname.startsWith('//')) return HOME_PATH;
  if (url.pathname === LOGIN_PATH || url.pathname === SIGN_UP_PATH) return HOME_PATH;
  return `${url.pathname}${url.search}${url.hash}`;
}
