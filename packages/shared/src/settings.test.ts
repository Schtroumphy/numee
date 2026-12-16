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

  it('rejette un seuil au-delà de la colonne smallint', () => {
    const r = updateUserSettingsSchema.safeParse({ loadThreshold: 40000 });
    expect(r.success).toBe(false);
    expect(JSON.stringify(r.error?.issues)).toContain('loadThreshold');
    expect(updateUserSettingsSchema.safeParse({ loadThreshold: 32767 }).success).toBe(true);
  });

  it('rejette des points hors 0..5', () => {
    const base = { appointment: 1, outing: 1, todo: 1, sport: 1 };
    expect(updateUserSettingsSchema.safeParse({ loadPoints: { ...base, todo: 6 } }).success).toBe(
      false,
    );
    expect(updateUserSettingsSchema.safeParse({ loadPoints: { ...base, todo: 5 } }).success).toBe(
      true,
    );
  });

  it('valide le fuseau IANA', () => {
    expect(updateUserSettingsSchema.safeParse({ timezone: 'Pas/UnFuseau' }).success).toBe(false);
    expect(updateUserSettingsSchema.safeParse({ timezone: 'x'.repeat(65) }).success).toBe(false);
    expect(updateUserSettingsSchema.safeParse({ timezone: 'Asia/Tokyo' }).success).toBe(true);
  });
});
