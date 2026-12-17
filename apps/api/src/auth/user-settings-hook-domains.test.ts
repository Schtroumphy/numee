import { describe, expect, it, vi } from 'vitest';
import type { Database } from '@numee/db';
import { createUserSettingsHook } from './user-settings-hook';

/** Base factice : l'insertion des réglages réussit, la transaction des domaines échoue. */
function fakeDb(domainsError: Error, calls: string[]) {
  return {
    insert: () => ({
      values: () => {
        calls.push('settings');
        return Promise.resolve();
      },
    }),
    transaction: () => {
      calls.push('domains');
      return Promise.reject(domainsError);
    },
    delete: () => ({
      where: () => {
        calls.push('compensation');
        return Promise.resolve();
      },
    }),
  } as unknown as Database;
}

describe('hook d’inscription : domaines par défaut', () => {
  it("CA1 · l'échec de la création des domaines compense (suppression de l'utilisateur) et relance l'erreur", async () => {
    const calls: string[] = [];
    const logger = { error: vi.fn() };
    const original = new Error('échec domaines');
    const hook = createUserSettingsHook(fakeDb(original, calls), logger);
    await expect(hook({ id: 'u1' })).rejects.toBe(original);
    expect(calls).toEqual(['settings', 'domains', 'compensation']);
    expect(logger.error).not.toHaveBeenCalled();
  });

  it("CA1 · échec de la compensation après échec des domaines : erreur d'origine relancée, journal sans PII", async () => {
    const logger = { error: vi.fn() };
    const original = new Error('échec domaines');
    const db = {
      insert: () => ({ values: () => Promise.resolve() }),
      transaction: () => Promise.reject(original),
      delete: () => ({ where: () => Promise.reject(new Error('secret@exemple.test')) }),
    } as unknown as Database;
    await expect(createUserSettingsHook(db, logger)({ id: 'u1' })).rejects.toBe(original);
    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain('secret@exemple.test');
  });
});
