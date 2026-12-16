import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { eq } from 'drizzle-orm';
import { userSettings } from '@numee/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createRepositories } from '../src/repositories/index';
import {
  createTestContext,
  resetData,
  seedUser,
  type SeededUser,
  type TestContext,
} from './helpers';

let ctx: TestContext;
let alice: SeededUser;
let bob: SeededUser;

beforeAll(async () => {
  ctx = await createTestContext();
});
afterAll(async () => {
  await resetData(ctx.pool);
  await ctx.close();
});
beforeEach(async () => {
  await resetData(ctx.pool);
  alice = await seedUser(ctx.db, 'alice@example.test', 'Europe/Paris');
  bob = await seedUser(ctx.db, 'bob@example.test', 'America/Montreal');
});

const rows = (userId: string) =>
  ctx.db.select().from(userSettings).where(eq(userSettings.userId, userId));

describe('repository des réglages, base réelle (CA6, CA7)', () => {
  it('CA6 · get : chacun ne voit que ses données', async () => {
    const a = await createRepositories(ctx.db, alice.id).userSettings.get();
    const b = await createRepositories(ctx.db, bob.id).userSettings.get();
    expect(a?.timezone).toBe('Europe/Paris');
    expect(b?.timezone).toBe('America/Montreal');
    expect(a?.userId).toBe(alice.id);
    expect(b?.userId).toBe(bob.id);
  });

  it("CA6 · update : n'affecte que l'utilisateur du repository", async () => {
    await createRepositories(ctx.db, alice.id).userSettings.update({ timezone: 'Asia/Tokyo' });
    expect((await rows(alice.id))[0]?.timezone).toBe('Asia/Tokyo');
    expect((await rows(bob.id))[0]?.timezone).toBe('America/Montreal');
  });

  it("CA6 · delete : n'affecte que l'utilisateur du repository", async () => {
    await createRepositories(ctx.db, alice.id).userSettings.delete();
    expect(await rows(alice.id)).toHaveLength(0);
    expect(await rows(bob.id)).toHaveLength(1);
  });

  it("CA6 · l'utilisateur sans ligne obtient « introuvable », jamais la ligne d'un autre", async () => {
    const carol = await seedUser(ctx.db, 'carol@example.test', 'Pacific/Auckland', false);
    const repo = createRepositories(ctx.db, carol.id).userSettings;
    expect(await repo.get()).toBeNull();
    await repo.delete();
    expect(await ctx.db.select().from(userSettings)).toHaveLength(2);
  });

  it("CA7 · création avec le user_id d'un autre : le user_id courant est imposé", async () => {
    const carol = await seedUser(ctx.db, 'carol@example.test', 'Pacific/Auckland', false);
    const repo = createRepositories(ctx.db, carol.id).userSettings;
    await repo.upsert({ timezone: 'Asia/Tokyo', userId: bob.id } as never);
    expect((await rows(carol.id))[0]?.timezone).toBe('Asia/Tokyo');
    // Bob n'a pas été touché
    expect(await rows(bob.id)).toHaveLength(1);
    expect((await rows(bob.id))[0]?.timezone).toBe('America/Montreal');
  });

  it('CA7 · repository sans user_id : construction refusée', () => {
    for (const bad of [undefined, null, '']) {
      expect(() => createRepositories(ctx.db, bad as never)).toThrow();
    }
  });
});

describe('structure : aucun accès hors repository (CA7)', () => {
  const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src');

  const read = (p: string) => readFileSync(path.join(SRC, p), 'utf8');

  it('CA7 · aucune méthode de repository ne reçoit de userId et toutes filtrent par user_id', () => {
    const file = read('repositories/user-settings.ts');
    expect(file).not.toMatch(/(async\s+)?\w+\(\s*userId\b/);
    const parts = file.split(/\.where\(/).slice(1);
    const accesses = (file.match(/\.(from|update|delete)\(/g) ?? []).length;
    expect(accesses).toBeGreaterThan(0);
    expect(parts.length).toBeGreaterThanOrEqual(accesses);
    for (const part of parts) expect(part.slice(0, 200)).toMatch(/userId/);
  });

  it("CA7 · les routes n'importent ni drizzle-orm ni @numee/db", () => {
    const dir = path.join(SRC, 'routes');
    const files = readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const content = readFileSync(path.join(dir, f), 'utf8');
      expect(content, f).not.toMatch(/from\s+['"](drizzle-orm|@numee\/db)/);
    }
  });

  it('CA5 · les routes ne lisent un utilisateur que dans request.user', () => {
    const dir = path.join(SRC, 'routes');
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.ts') && !x.endsWith('.test.ts'))) {
      const content = readFileSync(path.join(dir, f), 'utf8');
      expect(content, f).not.toMatch(/(body|params|query|headers)[^;\n]*user_?id/i);
    }
  });
});
