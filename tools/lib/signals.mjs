// Signaux d'arrêt et codes de sortie associés (pur : aucune entrée/sortie).

/** Signaux d'arrêt gérés et code de sortie conventionnel (128 + numéro du signal). */
export const TERMINATION_SIGNALS = Object.freeze([
  ['SIGINT', 130],
  ['SIGTERM', 143],
  ['SIGHUP', 129],
]);

/**
 * Code de sortie d'un signal d'arrêt, ou `null` si le signal n'est pas géré.
 * @param {string} signal
 * @returns {number | null}
 */
export function exitCodeForSignal(signal) {
  return TERMINATION_SIGNALS.find(([name]) => name === signal)?.[1] ?? null;
}

/**
 * Décide du traitement d'un signal reçu : seul le premier est relayé, les suivants sont ignorés
 * (et ne changent pas le code de sortie).
 * @param {number | null} received code déjà retenu (`null` : aucun signal reçu avant)
 * @param {string} signal
 * @returns {{ relay: boolean, code: number | null }}
 */
export function decideSignal(received, signal) {
  if (received !== null) return { relay: false, code: received };
  const code = exitCodeForSignal(signal);
  return code === null ? { relay: false, code: null } : { relay: true, code };
}
