import type { MessageKey } from '../i18n';

export interface NavRoute {
  readonly path: string;
  readonly labelKey: MessageKey;
  /** Décoratif : masqué aux lecteurs d'écran. */
  readonly emoji: string;
}

/** Page d'accueil par défaut (ADR 0006 §7). */
export const HOME_PATH = '/aujourdhui';

/** Pages d'authentification (publiques) et paramètre de la page à retrouver après connexion. */
export const LOGIN_PATH = '/connexion';
export const SIGN_UP_PATH = '/inscription';
export const RETURN_PARAM = 'retour';

/** Table de routes unique, partagée par la sidebar et le routeur. Ordre = ordre de la sidebar. */
export const NAV_ROUTES = [
  { path: '/aujourdhui', labelKey: 'nav.today', emoji: '☀️' },
  { path: '/semaine', labelKey: 'nav.week', emoji: '📅' },
  { path: '/mois', labelKey: 'nav.month', emoji: '🗓️' },
  { path: '/annee', labelKey: 'nav.year', emoji: '🎯' },
  { path: '/suivi', labelKey: 'nav.tracking', emoji: '📈' },
] as const satisfies readonly NavRoute[];
