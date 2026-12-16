import path from 'node:path';
import { MESSAGES } from '../messages.js';

export const UPLOAD_PATH_MAX_LENGTH = 255;

/**
 * Grammaire des chemins d'upload relatifs (ADR 0011 §7), identique au CHECK SQL
 * `annual_goals_image_path_ck` : segments `[A-Za-z0-9_-]+` séparés par `/`, points seulement à
 * l'intérieur d'un segment. Refuse `..`, `.`, `/` initial ou final, `//`, `\`, `:`, `%`, espaces,
 * octets nuls et caractères non ASCII.
 */
const SEGMENT = String.raw`[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*`;
export const UPLOAD_PATH_PATTERN = new RegExp(`^${SEGMENT}(?:/${SEGMENT})*$`);

export class UnsafeUploadPathError extends Error {
  override name = 'UnsafeUploadPathError';
  constructor() {
    super(MESSAGES.invalidImagePath);
  }
}

export function isSafeUploadRelativePath(relative: unknown): relative is string {
  return (
    typeof relative === 'string' &&
    relative.length <= UPLOAD_PATH_MAX_LENGTH &&
    UPLOAD_PATH_PATTERN.test(relative)
  );
}

/**
 * Vrai si `target` est strictement sous `base` (ni `base` lui-même, ni un dossier frère au préfixe
 * commun comme `/uploads-evil`). Fonctionne aussi pour la racine `/`. Lexical : aucun lien
 * symbolique n'est résolu.
 */
export function isPathInside(base: string, target: string): boolean {
  const relation = path.relative(base, target);
  return (
    relation !== '' &&
    relation !== '..' &&
    !relation.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relation)
  );
}

/**
 * Valide `relative` puis le résout sous `root` (chemin absolu, sinon `TypeError`).
 * Les liens symboliques ne sont pas résolus (limite connue, ADR 0011 §7) : le dossier n'est jamais
 * rempli par un client, seul le serveur y écrit des fichiers qu'il nomme lui-même.
 */
export function resolveUploadPath(root: string, relative: string): string {
  if (!path.isAbsolute(root))
    throw new TypeError('La racine des uploads doit être un chemin absolu.');
  if (!isSafeUploadRelativePath(relative)) throw new UnsafeUploadPathError();
  const base = path.resolve(root);
  const resolved = path.resolve(base, relative);
  if (!isPathInside(base, resolved)) throw new UnsafeUploadPathError();
  return resolved;
}
