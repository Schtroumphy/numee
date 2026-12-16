import { describe, expect, it } from 'vitest';
import { updateUserSettingsSchema } from './settings.js';

describe('updateUserSettingsSchema', () => {
  it('accepte une mise à jour partielle', () => {
    expect(updateUserSettingsSchema.safeParse({ loadThreshold: 10 }).success).toBe(true);
  });

  it.each(['userId', 'user_id', 'id'])('rejette le champ %s', (key) => {
    expect(updateUserSettingsSchema.safeParse({ [key]: 'x' }).success).toBe(false);
  });

  it('rejette un jour hors 1..7', () => {
    expect(updateUserSettingsSchema.safeParse({ weekStart: 8 }).success).toBe(false);
  });
});
