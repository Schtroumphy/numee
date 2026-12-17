import type { GoalStatus } from './year.js';

/** 5 Mio exactement (5 × 1024 × 1024 octets). */
export const GOAL_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

export const GOAL_IMAGE_FORMATS = ['jpeg', 'png', 'webp', 'gif'] as const;

export type GoalImageFormat = (typeof GOAL_IMAGE_FORMATS)[number];

export const GOAL_IMAGE_META: Record<GoalImageFormat, { mime: string; ext: string }> = {
  jpeg: { mime: 'image/jpeg', ext: 'jpg' },
  png: { mime: 'image/png', ext: 'png' },
  webp: { mime: 'image/webp', ext: 'webp' },
  gif: { mime: 'image/gif', ext: 'gif' },
};

const startsWith = (bytes: Uint8Array, signature: readonly number[], offset = 0): boolean =>
  bytes.length >= offset + signature.length && signature.every((b, i) => bytes[offset + i] === b);

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP = [0x57, 0x45, 0x42, 0x50];
const GIF87A = [0x47, 0x49, 0x46, 0x38, 0x37, 0x61];
const GIF89A = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61];

/** Format réel d'après les octets magiques ; `null` si inconnu (SVG, HTML, tronqué...). */
export function detectImageFormat(bytes: Uint8Array): GoalImageFormat | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'jpeg';
  if (startsWith(bytes, PNG)) return 'png';
  if (startsWith(bytes, GIF87A) || startsWith(bytes, GIF89A)) return 'gif';
  if (startsWith(bytes, RIFF) && startsWith(bytes, WEBP, 8)) return 'webp';
  return null;
}

export type ImageCheck =
  | { ok: true; format: GoalImageFormat }
  | { ok: false; reason: 'empty' | 'too_large' | 'unsupported' };

/** Taille (octets) + en-tête : refuse vide, > 5 Mio, signature inconnue. */
export function checkGoalImage(bytes: Uint8Array, byteLength: number = bytes.length): ImageCheck {
  if (byteLength <= 0) return { ok: false, reason: 'empty' };
  if (byteLength > GOAL_IMAGE_MAX_BYTES) return { ok: false, reason: 'too_large' };
  const format = detectImageFormat(bytes);
  return format ? { ok: true, format } : { ok: false, reason: 'unsupported' };
}

/** Un objectif archivé n'est modifiable qu'après désarchivage. */
export function canModifyGoal(status: GoalStatus): boolean {
  return status === 'active';
}
