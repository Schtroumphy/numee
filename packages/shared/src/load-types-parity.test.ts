import { LOAD_ITEM_TYPES } from '@numee/domain';
import { describe, expect, it } from 'vitest';
import { userSettingsSchema } from './settings.js';

describe('parité loadPoints du schéma et LOAD_ITEM_TYPES', () => {
  it('les clés du schéma Zod sont exactement les types d’éléments du domaine', () => {
    const schemaKeys = Object.keys(userSettingsSchema.shape.loadPoints.shape).sort();
    expect(schemaKeys).toEqual([...LOAD_ITEM_TYPES].sort());
  });
});
