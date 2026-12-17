import { createReadStream } from 'node:fs';
import { mkdir, open, rename, rm, stat } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import type { Readable } from 'node:stream';
import type { FastifyBaseLogger } from 'fastify';
import { GOAL_IMAGE_META, type GoalImageFormat } from '@numee/domain';
import { resolveUploadPath } from './paths.js';

export interface GoalImageStore {
  /** Écrit le fichier (temp + rename) sous `<userId>/<uuid>.<ext>` ; renvoie le chemin relatif. */
  save(userId: string, bytes: Buffer, format: GoalImageFormat): Promise<string>;
  /** Flux et taille ; `null` si le fichier n'existe pas ; lève si le chemin est dangereux. */
  open(relativePath: string): Promise<{ stream: Readable; size: number } | null>;
  /** Meilleur effort : journalise (sans le chemin complet) et ne lève jamais. */
  remove(relativePath: string): Promise<void>;
}

export function createGoalImageStore(uploadsDir: string, log: FastifyBaseLogger): GoalImageStore {
  const root = path.resolve(uploadsDir);

  return {
    async save(userId, bytes, format) {
      const relative = `${userId}/${randomUUID()}.${GOAL_IMAGE_META[format].ext}`;
      const target = resolveUploadPath(root, relative);
      const dir = path.dirname(target);
      await mkdir(dir, { recursive: true, mode: 0o700 });
      const temp = path.join(dir, `.${randomUUID()}.tmp`);
      try {
        const handle = await open(temp, 'wx', 0o600);
        try {
          await handle.writeFile(bytes);
        } finally {
          await handle.close();
        }
        await rename(temp, target);
      } catch (error) {
        await rm(temp, { force: true }).catch(() => undefined);
        throw error;
      }
      return relative;
    },

    async open(relativePath) {
      const target = resolveUploadPath(root, relativePath);
      try {
        const info = await stat(target);
        if (!info.isFile()) return null;
        return { stream: createReadStream(target), size: info.size };
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw error;
      }
    },

    async remove(relativePath) {
      try {
        await rm(resolveUploadPath(root, relativePath), { force: true });
      } catch (error) {
        log.warn(
          { code: (error as NodeJS.ErrnoException).code ?? 'inconnu' },
          "Suppression d'une image d'objectif impossible",
        );
      }
    },
  };
}
