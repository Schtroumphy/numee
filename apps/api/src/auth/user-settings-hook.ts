import { eq } from 'drizzle-orm';
import { userSettings, users, type Database } from '@numee/db';

/** Journal minimal (compatible pino) : jamais de PII ni de secret dans les entrées. */
export interface AuthLogger {
  error: (entry: Record<string, unknown>, message: string) => void;
}

export const consoleAuthLogger: AuthLogger = {
  error: (entry, message) =>
    console.error(JSON.stringify({ level: 'error', msg: message, ...entry })),
};

/**
 * Hook `user.create.after` : insère `user_settings` ; en cas d'échec, compense en supprimant
 * l'utilisateur puis relance l'erreur d'origine. Un échec de la compensation est journalisé à
 * part et ne remplace jamais l'erreur d'origine (ADR 0007 §6).
 */
export function createUserSettingsHook(db: Database, logger: AuthLogger = consoleAuthLogger) {
  return async (user: { id: string }): Promise<void> => {
    try {
      await db.insert(userSettings).values({ userId: user.id });
    } catch (error) {
      try {
        await db.delete(users).where(eq(users.id, user.id));
      } catch (compensationError) {
        logger.error(
          {
            userId: user.id,
            errorName: compensationError instanceof Error ? compensationError.name : 'inconnue',
          },
          "Échec de la compensation d'inscription : utilisateur sans réglages à nettoyer",
        );
      }
      throw error;
    }
  };
}
