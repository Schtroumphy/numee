import { describe, expect, it, vi } from 'vitest';
import type { Database } from '@numee/db';
import { createUserSettingsHook } from './user-settings-hook';

function fakeDb(insertError: Error, deleteError?: Error) {
  return {
    insert: () => ({ values: () => Promise.reject(insertError) }),
    delete: () => ({
      where: () => (deleteError ? Promise.reject(deleteError) : Promise.resolve()),
    }),
  } as unknown as Database;
}

describe('hook user_settings', () => {
  it("l'échec de la compensation ne remplace pas l'erreur d'origine et est journalisé sans PII", async () => {
    const logger = { error: vi.fn() };
    const original = new Error('échec insertion');
    const hook = createUserSettingsHook(fakeDb(original, new Error('secret@exemple.test')), logger);
    await expect(hook({ id: 'u1' })).rejects.toBe(original);
    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain('secret@exemple.test');
  });

  it("compensation réussie : erreur d'origine relancée, rien de journalisé", async () => {
    const logger = { error: vi.fn() };
    const original = new Error('échec insertion');
    await expect(createUserSettingsHook(fakeDb(original), logger)({ id: 'u1' })).rejects.toBe(
      original,
    );
    expect(logger.error).not.toHaveBeenCalled();
  });
});

describe('hook domaines par défaut', () => {
  function dbWithDefaultsFailure(failure: Error) {
    return {
      insert: () => ({ values: () => Promise.resolve() }),
      transaction: () => Promise.reject(failure),
      delete: () => ({ where: vi.fn(() => Promise.resolve()) }),
    } as unknown as Database;
  }

  it("l'échec de createDefaults compense (suppression) et relance l'erreur d'origine", async () => {
    const original = new Error('échec domaines');
    const db = dbWithDefaultsFailure(original);
    const deleteSpy = vi.spyOn(db, 'delete');
    await expect(createUserSettingsHook(db, { error: vi.fn() })({ id: 'u1' })).rejects.toBe(
      original,
    );
    expect(deleteSpy).toHaveBeenCalledTimes(1);
  });
});
