import { and, asc, eq, getTableColumns } from 'drizzle-orm';
import {
  annualGoals,
  lifeDomains,
  type AnnualGoal,
  type Database,
  type NewAnnualGoal,
} from '@numee/db';
import type { CreateAnnualGoalInput, UpdateAnnualGoalInput } from '@numee/shared';
import { isSafeUploadRelativePath } from '../uploads/paths.js';
import { GoalDomainNotFoundError, hasPgCode, InvalidImagePathError } from './errors.js';

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

/** Nom de la clé étrangère `annual_goals.domain_id` (schéma Drizzle). */
const DOMAIN_FK = 'annual_goals_domain_fk';

const EDITABLE = ['year', 'domainId', 'title', 'description', 'progress'] as const;

/** Ne garde que les colonnes éditables définies : `id`, `userId`, `status`, `imagePath`, dates ignorés. */
function editableValues(
  patch: UpdateAnnualGoalInput,
): Partial<Pick<NewAnnualGoal, (typeof EDITABLE)[number]>> {
  const kept: Partial<Pick<NewAnnualGoal, (typeof EDITABLE)[number]>> = {};
  for (const key of EDITABLE) {
    const value = patch[key];
    if (value !== undefined) Object.assign(kept, { [key]: value });
  }
  return kept;
}

/** Objectifs annuels de l'utilisatrice courante, toujours filtrés par `user_id` (ADR 0005 §4). */
export function createAnnualGoalsRepository(db: Database, userId: string) {
  const mine = (id: string) => and(eq(annualGoals.id, id), eq(annualGoals.userId, userId));

  /**
   * Vérifie que le domaine est le sien et le verrouille en `FOR SHARE` jusqu'à la fin de la
   * transaction : une suppression concurrente attend (ou a déjà abouti, et le domaine est alors
   * introuvable) au lieu de produire une violation de clé étrangère.
   */
  async function assertDomain(tx: Transaction, domainId: string): Promise<void> {
    const [row] = await tx
      .select({ id: lifeDomains.id })
      .from(lifeDomains)
      .where(and(eq(lifeDomains.id, domainId), eq(lifeDomains.userId, userId)))
      .for('share');
    if (!row) throw new GoalDomainNotFoundError(domainId);
  }

  /**
   * Filet : seule la violation de la clé étrangère du domaine (23503, `annual_goals_domain_fk`)
   * signifie que le domaine a disparu ; toute autre erreur (dont la FK utilisateur) reste telle quelle.
   */
  function domainGone(error: unknown, domainId: string): unknown {
    return hasPgCode(error, '23503', DOMAIN_FK) ? new GoalDomainNotFoundError(domainId) : error;
  }

  async function get(id: string): Promise<AnnualGoal | null> {
    const [row] = await db.select().from(annualGoals).where(mine(id));
    return row ?? null;
  }

  async function change(id: string, values: Partial<NewAnnualGoal>): Promise<AnnualGoal | null> {
    const [row] = await db.update(annualGoals).set(values).where(mine(id)).returning();
    return row ?? null;
  }

  return {
    /** Objectifs d'une année, triés par position du domaine puis ancienneté ; archivés exclus par défaut. */
    async listByYear(
      year: number,
      options: { includeArchived?: boolean } = {},
    ): Promise<AnnualGoal[]> {
      const filters = [eq(annualGoals.userId, userId), eq(annualGoals.year, year)];
      if (!options.includeArchived) filters.push(eq(annualGoals.status, 'active'));
      const rows = await db
        .select(getTableColumns(annualGoals))
        .from(annualGoals)
        .innerJoin(
          lifeDomains,
          and(eq(lifeDomains.userId, annualGoals.userId), eq(lifeDomains.id, annualGoals.domainId)),
        )
        .where(and(...filters))
        .orderBy(asc(lifeDomains.position), asc(annualGoals.createdAt), asc(annualGoals.id));
      return rows;
    },

    get,

    /** Crée un objectif actif à 0 %, sans image ; `GoalDomainNotFoundError` si le domaine n'est pas le sien. */
    async create(input: CreateAnnualGoalInput): Promise<AnnualGoal> {
      try {
        return await db.transaction(async (tx) => {
          await assertDomain(tx, input.domainId);
          const [row] = await tx
            .insert(annualGoals)
            .values({
              userId,
              year: input.year,
              domainId: input.domainId,
              title: input.title,
              description: input.description ?? null,
            })
            .returning();
          if (!row) throw new Error('Objectif non enregistré');
          return row;
        });
      } catch (error) {
        throw domainGone(error, input.domainId);
      }
    },

    async update(id: string, patch: UpdateAnnualGoalInput): Promise<AnnualGoal | null> {
      const values = editableValues(patch);
      if (Object.keys(values).length === 0) return get(id);
      const { domainId } = values;
      if (domainId === undefined) return change(id, values);
      try {
        return await db.transaction(async (tx) => {
          await assertDomain(tx, domainId);
          const [row] = await tx.update(annualGoals).set(values).where(mine(id)).returning();
          return row ?? null;
        });
      } catch (error) {
        throw domainGone(error, domainId);
      }
    },

    /** Idempotent. */
    archive: (id: string) => change(id, { status: 'archived' }),

    unarchive: (id: string) => change(id, { status: 'active' }),

    /** Enregistre la référence d'image (chemin relatif sûr sous `<userId>/`) ; aucun effet sur le disque. */
    async setImage(id: string, relativePath: string): Promise<AnnualGoal | null> {
      // Le fichier d'une utilisatrice vit sous `<userId>/` : jamais un chemin sous le dossier d'une autre.
      if (!isSafeUploadRelativePath(relativePath) || !relativePath.startsWith(`${userId}/`)) {
        throw new InvalidImagePathError();
      }
      return change(id, { imagePath: relativePath });
    },

    clearImage: (id: string) => change(id, { imagePath: null }),

    /** `false` si l'objectif est introuvable. Ne supprime aucun fichier. */
    async delete(id: string): Promise<boolean> {
      const rows = await db.delete(annualGoals).where(mine(id)).returning({ id: annualGoals.id });
      return rows.length > 0;
    },
  };
}

export type AnnualGoalsRepository = ReturnType<typeof createAnnualGoalsRepository>;
