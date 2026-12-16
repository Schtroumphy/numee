import { eq } from 'drizzle-orm';
import { userSettings, type Database, type UserSettings } from '@numee/db';
import type { UpdateUserSettingsInput } from '@numee/shared';

const EDITABLE = ['timezone', 'weekStart', 'reviewDay', 'loadThreshold', 'loadPoints'] as const;

/** Ne garde que les colonnes éditables définies : `id`, `userId` et dates fournis par l'appelant sont ignorés. */
function editableValues(values: UpdateUserSettingsInput): Partial<UpdateUserSettingsInput> {
  const kept: Partial<UpdateUserSettingsInput> = {};
  for (const key of EDITABLE) {
    const value = values[key];
    if (value !== undefined) Object.assign(kept, { [key]: value });
  }
  return kept;
}

/**
 * Réglages de l'utilisateur courant. L'utilisateur est fixé à la construction : aucune méthode
 * n'accepte d'identifiant d'utilisateur, toute requête est filtrée par `user_id` (ADR 0005 §4).
 */
export function createUserSettingsRepository(db: Database, userId: string) {
  async function get(): Promise<UserSettings | null> {
    const [row] = await db.select().from(userSettings).where(eq(userSettings.userId, userId));
    return row ?? null;
  }

  return {
    /** Réglages de l'utilisateur courant, ou `null` s'il n'en a pas. */
    get,

    /** Modifie les réglages existants ; `null` si l'utilisateur courant n'en a pas. */
    async update(patch: UpdateUserSettingsInput): Promise<UserSettings | null> {
      const values = editableValues(patch);
      if (Object.keys(values).length === 0) return get();
      const [row] = await db
        .update(userSettings)
        .set(values)
        .where(eq(userSettings.userId, userId))
        .returning();
      return row ?? null;
    },

    /** Crée ou met à jour les réglages ; le `user_id` courant est toujours imposé. */
    async upsert(values: UpdateUserSettingsInput): Promise<UserSettings> {
      const editable = editableValues(values);
      const [row] = await db
        .insert(userSettings)
        .values({ ...editable, userId })
        .onConflictDoUpdate({
          target: userSettings.userId,
          set: { ...editable, userId },
        })
        .returning();
      if (!row) throw new Error('Réglages non enregistrés');
      return row;
    },

    /** Supprime les réglages de l'utilisateur courant ; `false` s'il n'y en avait pas. */
    async delete(): Promise<boolean> {
      const rows = await db
        .delete(userSettings)
        .where(eq(userSettings.userId, userId))
        .returning({ id: userSettings.id });
      return rows.length > 0;
    },
  };
}

export type UserSettingsRepository = ReturnType<typeof createUserSettingsRepository>;
