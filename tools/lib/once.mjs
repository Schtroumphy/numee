// Mémorisation d'une fonction asynchrone : tous les appelants reçoivent la même promesse.

/**
 * Enveloppe `fn` pour qu'elle ne s'exécute qu'une fois ; chaque appel (même concurrent) renvoie
 * la promesse du premier, donc attend la fin réelle du travail.
 * @template T
 * @param {() => Promise<T>} fn
 * @returns {() => Promise<T>}
 */
export function once(fn) {
  /** @type {Promise<T> | undefined} */
  let promise;
  return () => {
    promise ??= Promise.resolve().then(fn);
    return promise;
  };
}
