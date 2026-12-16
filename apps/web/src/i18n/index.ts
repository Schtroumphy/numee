import { fr } from './fr';

type Paths<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${Prefix}${K}` : Paths<T[K], `${Prefix}${K}.`>;
}[keyof T & string];

/** Clé de message : chemin hiérarchique dans `fr.ts` (ex. `nav.today`). */
export type MessageKey = Paths<typeof fr>;

/** Retourne le texte français de la clé (langue unique pour l'instant). */
export function t(key: MessageKey): string {
  let node: unknown = fr;
  for (const part of key.split('.')) {
    node = (node as Record<string, unknown>)[part];
  }
  return node as string;
}
