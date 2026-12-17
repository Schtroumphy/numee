import { and, asc, count, eq, sql } from 'drizzle-orm';
import { DEFAULT_LIFE_DOMAINS, planDomainDeletion } from '@numee/domain';
import {
  annualGoals,
  DOMAINS_LOCK_NAMESPACE,
  lifeDomains,
  type Database,
  type LifeDomain,
} from '@numee/db';
import type { CreateLifeDomainInput, UpdateLifeDomainInput } from '@numee/shared';
import {
  GoalDomainNotFoundError,
  hasPgCode,
  InvalidMoveTargetError,
  InvalidReorderError,
  LastDomainWithGoalsError,
  LifeDomainInUseError,
} from './errors.js';

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

export { DOMAINS_LOCK_NAMESPACE };

/** Domaines de vie de l'utilisatrice courante, toujours filtrés par `user_id` (ADR 0005 §4). */
export function createLifeDomainsRepository(db: Database, userId: string) {
  const ordered = [asc(lifeDomains.position), asc(lifeDomains.createdAt), asc(lifeDomains.id)];

  /**
   * Sérialise les mutations de position ou d'existence des domaines d'une même utilisatrice
   * (`createDefaults`, `create`, `delete`, `reorder` ; ADR 0011 §5). Le renommage et le changement
   * d'emoji (`update`) n'y sont pas soumis : ils ne touchent ni position ni existence. À prendre
   * en premier dans chaque transaction concernée, avant tout verrou de ligne ; relâché au commit.
   */
  async function lockDomains(tx: Transaction): Promise<void> {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${DOMAINS_LOCK_NAMESPACE}), hashtext(${userId}))`,
    );
  }

  async function list(executor: Database | Transaction = db): Promise<LifeDomain[]> {
    return executor
      .select()
      .from(lifeDomains)
      .where(eq(lifeDomains.userId, userId))
      .orderBy(...ordered);
  }

  async function nextPosition(tx: Transaction): Promise<number> {
    const [row] = await tx
      .select({ max: sql<number | null>`max(${lifeDomains.position})` })
      .from(lifeDomains)
      .where(eq(lifeDomains.userId, userId));
    return row?.max == null ? 0 : Number(row.max) + 1;
  }

  async function insert(tx: Transaction, input: CreateLifeDomainInput): Promise<LifeDomain> {
    const [row] = await tx
      .insert(lifeDomains)
      .values({
        userId,
        name: input.name,
        emoji: input.emoji ?? null,
        position: await nextPosition(tx),
      })
      .returning();
    if (!row) throw new Error('Domaine non enregistré');
    return row;
  }

  async function get(id: string): Promise<LifeDomain | null> {
    const [row] = await db
      .select()
      .from(lifeDomains)
      .where(and(eq(lifeDomains.id, id), eq(lifeDomains.userId, userId)));
    return row ?? null;
  }

  return {
    /** Domaines dans l'ordre d'affichage (position, puis ancienneté, puis id). */
    list: () => list(),

    /** `null` si le domaine n'existe pas ou appartient à une autre utilisatrice. */
    get,

    /** Ajoute le domaine en fin de liste. */
    create: (input: CreateLifeDomainInput): Promise<LifeDomain> =>
      db.transaction(async (tx) => {
        await lockDomains(tx);
        return insert(tx, input);
      }),

    /** Modifie nom et emoji uniquement ; `id`, `userId`, `position` du patch sont ignorés. */
    async update(id: string, patch: UpdateLifeDomainInput): Promise<LifeDomain | null> {
      const values: { name?: string; emoji?: string | null } = {};
      if (patch.name !== undefined) values.name = patch.name;
      if (patch.emoji !== undefined) values.emoji = patch.emoji;
      if (Object.keys(values).length === 0) return get(id);
      const [row] = await db
        .update(lifeDomains)
        .set(values)
        .where(and(eq(lifeDomains.id, id), eq(lifeDomains.userId, userId)))
        .returning();
      return row ?? null;
    },

    /**
     * Réordonne atomiquement : `ids` doit contenir exactement les domaines de l'utilisatrice,
     * sans doublon. Positions denses 0..n-1. Rien n'est écrit si la liste est refusée.
     */
    async reorder(ids: string[]): Promise<LifeDomain[]> {
      return db.transaction(async (tx) => {
        await lockDomains(tx);
        const current = await tx
          .select({ id: lifeDomains.id })
          .from(lifeDomains)
          .where(eq(lifeDomains.userId, userId))
          .for('update');
        if (new Set(ids).size !== ids.length) throw new InvalidReorderError('duplicate');
        const known = new Set(current.map((row) => row.id));
        if (ids.some((id) => !known.has(id))) throw new InvalidReorderError('unknown');
        if (ids.length !== known.size) throw new InvalidReorderError('missing');
        for (const [position, id] of ids.entries()) {
          await tx
            .update(lifeDomains)
            .set({ position })
            .where(and(eq(lifeDomains.id, id), eq(lifeDomains.userId, userId)));
        }
        return list(tx);
      });
    },

    /**
     * Supprime le domaine et retasse les positions. Avec des objectifs (actifs ou archivés), la
     * suppression exige `moveGoalsTo` : ils sont déplacés dans la même transaction (tout ou rien).
     * La décision vient de `planDomainDeletion` (domaine). `false` si le domaine est introuvable.
     */
    async delete(
      id: string,
      options: { moveGoalsTo?: string | null | undefined } = {},
    ): Promise<boolean> {
      const moveToId = options.moveGoalsTo ?? null;
      try {
        return await db.transaction(async (tx) => {
          await lockDomains(tx);
          const [target] = await tx
            .select({ id: lifeDomains.id })
            .from(lifeDomains)
            .where(and(eq(lifeDomains.id, id), eq(lifeDomains.userId, userId)))
            .for('update');
          if (!target) return false;
          const domainIds = (await list(tx)).map((domain) => domain.id);
          const [usage] = await tx
            .select({ total: count() })
            .from(annualGoals)
            .where(and(eq(annualGoals.userId, userId), eq(annualGoals.domainId, id)));
          const goalCount = Number(usage?.total ?? 0);
          const plan = planDomainDeletion({ domainId: id, domainIds, goalCount, moveToId });
          if (plan.action === 'refuse') {
            if (plan.reason === 'last_domain') throw new LastDomainWithGoalsError(id);
            if (plan.reason === 'needs_target') throw new LifeDomainInUseError(id, goalCount);
            if (moveToId === id) throw new InvalidMoveTargetError(id);
            throw new GoalDomainNotFoundError(moveToId ?? id);
          }
          if (plan.action === 'move_then_delete') {
            await tx
              .update(annualGoals)
              .set({ domainId: plan.targetId })
              .where(and(eq(annualGoals.userId, userId), eq(annualGoals.domainId, id)));
          }
          await tx
            .delete(lifeDomains)
            .where(and(eq(lifeDomains.id, id), eq(lifeDomains.userId, userId)));
          const remaining = await list(tx);
          for (const [position, domain] of remaining.entries()) {
            if (domain.position === position) continue;
            await tx
              .update(lifeDomains)
              .set({ position })
              .where(and(eq(lifeDomains.id, domain.id), eq(lifeDomains.userId, userId)));
          }
          return true;
        });
      } catch (error) {
        if (!(error instanceof LifeDomainInUseError) && hasPgCode(error, '23503')) {
          throw new LifeDomainInUseError(id, 0);
        }
        throw error;
      }
    },

    /** Crée les domaines par défaut si l'utilisatrice n'en a aucun ; sinon ne fait rien. */
    async createDefaults(): Promise<LifeDomain[]> {
      return db.transaction(async (tx) => {
        await lockDomains(tx);
        const existing = await list(tx);
        if (existing.length > 0) return existing;
        for (const domain of DEFAULT_LIFE_DOMAINS) {
          await insert(tx, { name: domain.name, emoji: domain.emoji });
        }
        return list(tx);
      });
    },
  };
}

export type LifeDomainsRepository = ReturnType<typeof createLifeDomainsRepository>;
