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
import { GoalDomainNotFoundError, InvalidImagePathError } from './errors.js';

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

  async function assertDomain(domainId: string): Promise<void> {
    const [row] = await db
      .select({ id: lifeDomains.id })
      .from(lifeDomains)
      .where(and(eq(lifeDomains.id, domainId), eq(lifeDomains.userId, userId)));
    if (!row) throw new GoalDomainNotFoundError(domainId);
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
      await assertDomain(input.domainId);
      const [row] = await db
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
    },

    async update(id: string, patch: UpdateAnnualGoalInput): Promise<AnnualGoal | null> {
      const values = editableValues(patch);
      if (Object.keys(values).length === 0) return get(id);
      if (values.domainId !== undefined) await assertDomain(values.domainId);
      return change(id, values);
    },

    /** Idempotent. */
    archive: (id: string) => change(id, { status: 'archived' }),

    unarchive: (id: string) => change(id, { status: 'active' }),

    /** Enregistre la référence d'image (chemin relatif sûr) ; aucun effet sur le disque. */
    async setImage(id: string, relativePath: string): Promise<AnnualGoal | null> {
      if (!isSafeUploadRelativePath(relativePath)) throw new InvalidImagePathError();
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
