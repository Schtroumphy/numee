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
 * Valide `relative` puis le résout sous `root` (chemin absolu, sinon `TypeError`).
 * Les liens symboliques ne sont pas résolus (limite documentée dans le plan xt2.1).
 */
export function resolveUploadPath(root: string, relative: string): string {
  if (!path.isAbsolute(root))
    throw new TypeError('La racine des uploads doit être un chemin absolu.');
  if (!isSafeUploadRelativePath(relative)) throw new UnsafeUploadPathError();
  const base = path.resolve(root);
  const resolved = path.resolve(base, relative);
  if (!resolved.startsWith(base + path.sep)) throw new UnsafeUploadPathError();
  return resolved;
}
