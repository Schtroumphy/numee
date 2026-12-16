import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import {
  DEFAULT_LIFE_DOMAINS,
  GOAL_STATUSES,
  PROGRESS_MAX,
  PROGRESS_MIN,
  YEAR_MAX,
  YEAR_MIN,
} from '@numee/domain';
import { generateId } from '../src/schema/index';
import { cleanData, createTestPool, q } from './helpers';

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

let pool: pg.Pool;

beforeAll(() => {
  pool = createTestPool();
});
afterEach(async () => {
  await cleanData(pool);
});
afterAll(async () => {
  await pool.end();
});

async function mkUser(email: string): Promise<string> {
  const id = generateId();
  await pool.query('INSERT INTO users (id, email) VALUES ($1, $2)', [id, email]);
  return id;
}

async function mkDomain(
  userId: string,
  over: { name?: string; emoji?: string | null; position?: number } = {},
): Promise<string> {
  const id = generateId();
  await pool.query(
    'INSERT INTO life_domains (id, user_id, name, emoji, position) VALUES ($1, $2, $3, $4, $5)',
    [id, userId, over.name ?? 'Santé', over.emoji ?? null, over.position ?? 0],
  );
  return id;
}

interface GoalOver {
  year?: number;
  title?: string;
  description?: string | null;
  progress?: number;
  imagePath?: string | null;
  status?: string;
}

async function mkGoal(userId: string, domainId: string, over: GoalOver = {}): Promise<string> {
  const id = generateId();
  await pool.query(
    `INSERT INTO annual_goals (id, user_id, year, domain_id, title, description, progress, image_path, status)
     VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7, 0), $8, COALESCE($9, 'active'))`,
    [
      id,
      userId,
      over.year ?? 2026,
      domainId,
      over.title ?? 'Courir un semi',
      over.description ?? null,
      over.progress ?? null,
      over.imagePath ?? null,
      over.status ?? null,
    ],
  );
  return id;
}

/** Code SQLSTATE de l'erreur levée (ou `null` si la requête réussit). */
async function sqlState(run: () => Promise<unknown>): Promise<string | null> {
  try {
    await run();
    return null;
  } catch (error) {
    return (error as { code?: string }).code ?? 'sans-code';
  }
}

const count = async (table: string, where = 'true', params: unknown[] = []): Promise<number> =>
  Number((await q(pool, `SELECT count(*)::int AS n FROM ${table} WHERE ${where}`, params))[0]?.n);

describe('life_domains : défauts et CHECK (CA1)', () => {
  it('CA1 · emoji absent : le domaine existe avec un emoji NULL, id UUID v7, dates renseignées', async () => {
    const u = await mkUser('a@example.fr');
    const id = await mkDomain(u, { name: 'Santé' });
    const [row] = await q(pool, 'SELECT * FROM life_domains WHERE id = $1', [id]);
    expect(row?.id).toMatch(UUID_V7);
    expect(row).toMatchObject({ user_id: u, name: 'Santé', emoji: null, position: 0 });
    expect(row?.created_at).toBeInstanceOf(Date);
    expect(row?.updated_at).toBeInstanceOf(Date);
  });

  it.each([
    ['vide', ''],
    ['espaces seuls', '   '],
    ['tabulation et espaces', ' \t '],
  ])('CA1 · nom %s refusé (23514)', async (_l, name) => {
    const u = await mkUser('a@example.fr');
    expect(await sqlState(() => mkDomain(u, { name }))).toBe('23514');
  });

  it('CA1 · nom de 41 caractères refusé, 40 acceptés', async () => {
    const u = await mkUser('a@example.fr');
    expect(await sqlState(() => mkDomain(u, { name: 'x'.repeat(41) }))).toBe('23514');
    expect(await sqlState(() => mkDomain(u, { name: 'x'.repeat(40) }))).toBeNull();
  });

  it("CA1 · borne sur la valeur brute : 40 caractères utiles entourés d'espaces refusés (0006)", async () => {
    const u = await mkUser('a@example.fr');
    expect(await sqlState(() => mkDomain(u, { name: ` ${'x'.repeat(40)} ` }))).toBe('23514');
    expect(await sqlState(() => mkDomain(u, { name: `${' '.repeat(100)}x` }))).toBe('23514');
    // Les points de code comptent pour 1 : 40 emojis passent, 41 non.
    expect(await sqlState(() => mkDomain(u, { name: '😀'.repeat(40) }))).toBeNull();
    expect(await sqlState(() => mkDomain(u, { name: '😀'.repeat(41) }))).toBe('23514');
  });

  it('CA1 · emoji vide ou de 17 caractères refusé, 16 acceptés', async () => {
    const u = await mkUser('a@example.fr');
    expect(await sqlState(() => mkDomain(u, { emoji: '' }))).toBe('23514');
    expect(await sqlState(() => mkDomain(u, { emoji: 'e'.repeat(17) }))).toBe('23514');
    expect(await sqlState(() => mkDomain(u, { emoji: 'e'.repeat(16) }))).toBeNull();
  });

  it('CA2 · position négative refusée, 0 acceptée', async () => {
    const u = await mkUser('a@example.fr');
    expect(await sqlState(() => mkDomain(u, { position: -1 }))).toBe('23514');
    expect(await sqlState(() => mkDomain(u, { position: 0 }))).toBeNull();
  });

  it('CA1 · deux domaines de même nom acceptés (nom non unique)', async () => {
    const u = await mkUser('a@example.fr');
    await mkDomain(u, { name: 'Santé', position: 0 });
    expect(await sqlState(() => mkDomain(u, { name: 'Santé', position: 1 }))).toBeNull();
    expect(await count('life_domains', 'user_id = $1', [u])).toBe(2);
  });

  it("CA2 · pas d'unicité (user_id, position) en base : le réordonnancement est applicatif", async () => {
    const u = await mkUser('a@example.fr');
    await mkDomain(u, { name: 'A', position: 0 });
    expect(await sqlState(() => mkDomain(u, { name: 'B', position: 0 }))).toBeNull();
  });

  it('CA1 · user_id obligatoire et clé étrangère vers users', async () => {
    expect(
      await sqlState(() =>
        pool.query(
          'INSERT INTO life_domains (id, user_id, name, position) VALUES ($1, NULL, $2, 0)',
          [generateId(), 'X'],
        ),
      ),
    ).toBe('23502');
    expect(await sqlState(() => mkDomain(generateId()))).toBe('23503');
  });
});

describe('annual_goals : défauts et CHECK (CA3, CA4, CA5, CA8)', () => {
  async function ctx() {
    const u = await mkUser('a@example.fr');
    const d = await mkDomain(u);
    return { u, d };
  }

  it('CA3 · défauts : progress 0, status active, description / image_path NULL, id UUID v7', async () => {
    const { u, d } = await ctx();
    const id = generateId();
    await pool.query(
      'INSERT INTO annual_goals (id, user_id, year, domain_id, title) VALUES ($1, $2, 2026, $3, $4)',
      [id, u, d, 'Courir un semi'],
    );
    const [row] = await q(pool, 'SELECT * FROM annual_goals WHERE id = $1', [id]);
    expect(row?.id).toMatch(UUID_V7);
    expect(row).toMatchObject({
      user_id: u,
      domain_id: d,
      year: 2026,
      title: 'Courir un semi',
      progress: 0,
      status: 'active',
      description: null,
      image_path: null,
    });
    expect(row?.created_at).toBeInstanceOf(Date);
  });

  it.each([
    ['titre', 'title'],
    ['année', 'year'],
    ['domaine', 'domain_id'],
    ['utilisatrice', 'user_id'],
  ])('CA3 · %s obligatoire (NOT NULL)', async (_l, column) => {
    const { u, d } = await ctx();
    const values: Record<string, unknown> = {
      id: generateId(),
      user_id: u,
      year: 2026,
      domain_id: d,
      title: 'T',
    };
    values[column] = null;
    const cols = Object.keys(values);
    expect(
      await sqlState(() =>
        pool.query(
          `INSERT INTO annual_goals (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')})`,
          Object.values(values),
        ),
      ),
    ).toBe('23502');
  });

  it.each([
    ['vide', ''],
    ['espaces seuls', '   '],
  ])('CA3 · titre %s refusé', async (_l, title) => {
    const { u, d } = await ctx();
    expect(await sqlState(() => mkGoal(u, d, { title }))).toBe('23514');
  });

  it('CA3 · titre de 121 caractères refusé, 120 acceptés', async () => {
    const { u, d } = await ctx();
    expect(await sqlState(() => mkGoal(u, d, { title: 'x'.repeat(121) }))).toBe('23514');
    expect(await sqlState(() => mkGoal(u, d, { title: 'x'.repeat(120) }))).toBeNull();
  });

  it('CA3 · borne sur la valeur brute du titre : espaces autour refusés au-delà de 120 (0006)', async () => {
    const { u, d } = await ctx();
    expect(await sqlState(() => mkGoal(u, d, { title: ` ${'x'.repeat(120)} ` }))).toBe('23514');
    expect(await sqlState(() => mkGoal(u, d, { title: '😀'.repeat(120) }))).toBeNull();
  });

  it('CA3 · description de 2001 caractères refusée, 2000 acceptés', async () => {
    const { u, d } = await ctx();
    expect(await sqlState(() => mkGoal(u, d, { description: 'x'.repeat(2001) }))).toBe('23514');
    expect(await sqlState(() => mkGoal(u, d, { description: 'x'.repeat(2000) }))).toBeNull();
  });

  it('CA3 · année : 1999 et 2101 refusées, 2000 et 2100 acceptées', async () => {
    const { u, d } = await ctx();
    expect(await sqlState(() => mkGoal(u, d, { year: YEAR_MIN - 1 }))).toBe('23514');
    expect(await sqlState(() => mkGoal(u, d, { year: YEAR_MAX + 1 }))).toBe('23514');
    expect(await sqlState(() => mkGoal(u, d, { year: YEAR_MIN }))).toBeNull();
    expect(await sqlState(() => mkGoal(u, d, { year: YEAR_MAX }))).toBeNull();
  });

  it('CA3 · plusieurs objectifs dans le même couple année + domaine acceptés', async () => {
    const { u, d } = await ctx();
    await mkGoal(u, d, { year: 2026, title: 'Un' });
    expect(await sqlState(() => mkGoal(u, d, { year: 2026, title: 'Deux' }))).toBeNull();
  });

  it('CA4 · progression : -1 et 101 refusées, 0 et 100 acceptées', async () => {
    const { u, d } = await ctx();
    expect(await sqlState(() => mkGoal(u, d, { progress: PROGRESS_MIN - 1 }))).toBe('23514');
    expect(await sqlState(() => mkGoal(u, d, { progress: PROGRESS_MAX + 1 }))).toBe('23514');
    expect(await sqlState(() => mkGoal(u, d, { progress: PROGRESS_MIN }))).toBeNull();
    expect(await sqlState(() => mkGoal(u, d, { progress: PROGRESS_MAX }))).toBeNull();
  });

  it("CA4 · la progression d'un objectif existant ne peut pas sortir de 0..100 par UPDATE", async () => {
    const { u, d } = await ctx();
    const id = await mkGoal(u, d);
    expect(
      await sqlState(() =>
        pool.query('UPDATE annual_goals SET progress = 101 WHERE id = $1', [id]),
      ),
    ).toBe('23514');
    expect(
      await sqlState(() =>
        pool.query('UPDATE annual_goals SET progress = 100 WHERE id = $1', [id]),
      ),
    ).toBeNull();
  });

  it('CA5 · statut : « done » et vide refusés, active et archived acceptés', async () => {
    const { u, d } = await ctx();
    expect(await sqlState(() => mkGoal(u, d, { status: 'done' }))).toBe('23514');
    expect(await sqlState(() => mkGoal(u, d, { status: '' }))).toBe('23514');
    for (const status of GOAL_STATUSES) {
      expect(await sqlState(() => mkGoal(u, d, { status }))).toBeNull();
    }
  });

  it('CA5 · un objectif archivé reste en base, rattaché à son domaine et à son année, et redevient actif', async () => {
    const { u, d } = await ctx();
    const id = await mkGoal(u, d, { year: 2027 });
    await pool.query("UPDATE annual_goals SET status = 'archived' WHERE id = $1", [id]);
    let [row] = await q(pool, 'SELECT status, domain_id, year FROM annual_goals WHERE id = $1', [
      id,
    ]);
    expect(row).toMatchObject({ status: 'archived', domain_id: d, year: 2027 });
    await pool.query("UPDATE annual_goals SET status = 'active' WHERE id = $1", [id]);
    [row] = await q(pool, 'SELECT status FROM annual_goals WHERE id = $1', [id]);
    expect(row?.status).toBe('active');
  });

  describe('CA8 · image_path : grammaire commune', () => {
    const REFUSES: Array<[string, string]> = [
      ['absolu', '/abs'],
      ['absolu /etc/passwd', '/etc/passwd'],
      ['traversée ..', '../x'],
      ['traversée au milieu', 'a/../b'],
      ['.. seul', '..'],
      ['.. final', 'a/..'],
      ['segment .', 'a/./b'],
      ['préfixe ./', './a'],
      ['antislash', 'a\\b'],
      ['lecteur Windows', 'C:\\x'],
      ['lecteur Windows /', 'C:/x'],
      ['deux-points', 'C:x'],
      ['UNC', '\\\\srv\\x'],
      ['pourcentage', 'a%2e'],
      ['encodage de ..', '%2e%2e/x'],
      ['encodage de /', '..%2fx'],
      ['%00 littéral', 'a%00b'],
      ['espace', 'a b'],
      ['espace en fin', 'a.png '],
      ['retour à la ligne final', 'a\n'],
      ['non-ASCII', 'é.png'],
      ['points de suspension U+2025', 'a\u2025/b'],
      ['point pleine chasse U+FF0E', 'a\uFF0E\uFF0E/b'],
      ['chaîne vide', ''],
      ['double séparateur', 'a//b'],
      ['séparateur final', 'a/'],
      ['fichier caché', '.hidden'],
      ['segment caché', 'a/.b'],
      ['point final', 'a.'],
      ['points consécutifs', 'a..b'],
      ['256 caractères', 'a'.repeat(256)],
    ];

    it.each(REFUSES)('CA8 · %s refusé (23514)', async (_l, imagePath) => {
      const { u, d } = await ctx();
      expect(await sqlState(() => mkGoal(u, d, { imagePath }))).toBe('23514');
    });

    it('CA8 · un octet nul est refusé (jamais stocké)', async () => {
      const { u, d } = await ctx();
      expect(await sqlState(() => mkGoal(u, d, { imagePath: 'a\0b' }))).not.toBeNull();
      expect(await count('annual_goals')).toBe(0);
    });

    it.each(['u/g-1.png', 'u1/g1-abc.png', 'a/b.c.d', 'a_b-c', 'a'.repeat(255)])(
      'CA8 · %s accepté',
      async (imagePath) => {
        const { u, d } = await ctx();
        expect(await sqlState(() => mkGoal(u, d, { imagePath }))).toBeNull();
      },
    );

    it("CA8 · l'UPDATE est soumis à la même grammaire", async () => {
      const { u, d } = await ctx();
      const id = await mkGoal(u, d, { imagePath: 'u/g.png' });
      expect(
        await sqlState(() =>
          pool.query('UPDATE annual_goals SET image_path = $1 WHERE id = $2', ['../x', id]),
        ),
      ).toBe('23514');
      expect(
        await sqlState(() =>
          pool.query('UPDATE annual_goals SET image_path = NULL WHERE id = $1', [id]),
        ),
      ).toBeNull();
    });
  });
});

describe('clé étrangère composite et RESTRICT (CA6, CA7)', () => {
  it('CA7 · un objectif de A ne peut pas viser le domaine de B (23503)', async () => {
    const a = await mkUser('a@example.fr');
    const b = await mkUser('b@example.fr');
    await mkDomain(a);
    const domainB = await mkDomain(b);
    expect(await sqlState(() => mkGoal(a, domainB))).toBe('23503');
    expect(await count('annual_goals')).toBe(0);
  });

  it('CA7 · déplacer un objectif de A vers le domaine de B par UPDATE est refusé (23503)', async () => {
    const a = await mkUser('a@example.fr');
    const b = await mkUser('b@example.fr');
    const domainA = await mkDomain(a);
    const domainB = await mkDomain(b);
    const goal = await mkGoal(a, domainA);
    expect(
      await sqlState(() =>
        pool.query('UPDATE annual_goals SET domain_id = $1 WHERE id = $2', [domainB, goal]),
      ),
    ).toBe('23503');
    const [row] = await q(pool, 'SELECT domain_id FROM annual_goals WHERE id = $1', [goal]);
    expect(row?.domain_id).toBe(domainA);
  });

  it('CA7 · domaine inexistant refusé (23503)', async () => {
    const a = await mkUser('a@example.fr');
    expect(await sqlState(() => mkGoal(a, generateId()))).toBe('23503');
  });

  it('CA6 · supprimer un domaine portant un objectif actif est refusé (23503), tout est inchangé', async () => {
    const a = await mkUser('a@example.fr');
    const d = await mkDomain(a);
    const g = await mkGoal(a, d);
    expect(await sqlState(() => pool.query('DELETE FROM life_domains WHERE id = $1', [d]))).toBe(
      '23503',
    );
    expect(await count('life_domains', 'id = $1', [d])).toBe(1);
    expect(await count('annual_goals', 'id = $1', [g])).toBe(1);
  });

  it("CA6 · l'objectif archivé bloque aussi la suppression du domaine", async () => {
    const a = await mkUser('a@example.fr');
    const d = await mkDomain(a);
    await mkGoal(a, d, { status: 'archived' });
    expect(await sqlState(() => pool.query('DELETE FROM life_domains WHERE id = $1', [d]))).toBe(
      '23503',
    );
    expect(await count('life_domains')).toBe(1);
  });

  it('CA6 · un domaine sans objectif se supprime ; celui qui en porte reste', async () => {
    const a = await mkUser('a@example.fr');
    const libre = await mkDomain(a, { name: 'Libre', position: 0 });
    const occupe = await mkDomain(a, { name: 'Occupé', position: 1 });
    await mkGoal(a, occupe);
    expect(
      await sqlState(() => pool.query('DELETE FROM life_domains WHERE id = $1', [libre])),
    ).toBeNull();
    expect(await count('life_domains', 'id = $1', [libre])).toBe(0);
    expect(await count('life_domains', 'id = $1', [occupe])).toBe(1);
  });

  it("CA6 · après suppression de l'objectif, le domaine peut être supprimé", async () => {
    const a = await mkUser('a@example.fr');
    const d = await mkDomain(a);
    const g = await mkGoal(a, d);
    await pool.query('DELETE FROM annual_goals WHERE id = $1', [g]);
    expect(
      await sqlState(() => pool.query('DELETE FROM life_domains WHERE id = $1', [d])),
    ).toBeNull();
  });

  it('CA7 · supprimer le compte de A supprime ses domaines et objectifs sans toucher à B (RESTRICT non bloquant)', async () => {
    const a = await mkUser('a@example.fr');
    const b = await mkUser('b@example.fr');
    const da = await mkDomain(a);
    const db_ = await mkDomain(b);
    await mkGoal(a, da);
    await mkGoal(a, da, { status: 'archived' });
    const gb = await mkGoal(b, db_);
    expect(await sqlState(() => pool.query('DELETE FROM users WHERE id = $1', [a]))).toBeNull();
    expect(await count('life_domains', 'user_id = $1', [a])).toBe(0);
    expect(await count('annual_goals', 'user_id = $1', [a])).toBe(0);
    expect(await count('life_domains', 'user_id = $1', [b])).toBe(1);
    expect(await count('annual_goals', 'id = $1', [gb])).toBe(1);
  });

  it("CA7 · supprimer le compte fonctionne quel que soit l'ordre de création", async () => {
    const a = await mkUser('a@example.fr');
    const d1 = await mkDomain(a, { name: 'Un', position: 0 });
    const d2 = await mkDomain(a, { name: 'Deux', position: 1 });
    await mkGoal(a, d2);
    await mkGoal(a, d1);
    expect(await sqlState(() => pool.query('DELETE FROM users WHERE id = $1', [a]))).toBeNull();
    expect(await count('life_domains')).toBe(0);
    expect(await count('annual_goals')).toBe(0);
  });
});

describe('triggers updated_at (CA3 structure)', () => {
  it('life_domains : updated_at avance après UPDATE, created_at inchangé', async () => {
    const u = await mkUser('a@example.fr');
    const id = await mkDomain(u);
    const [before] = await q(
      pool,
      'SELECT created_at, updated_at FROM life_domains WHERE id = $1',
      [id],
    );
    await new Promise((r) => setTimeout(r, 25));
    await pool.query("UPDATE life_domains SET name = 'Autre' WHERE id = $1", [id]);
    const [after] = await q(pool, 'SELECT created_at, updated_at FROM life_domains WHERE id = $1', [
      id,
    ]);
    expect((after?.updated_at as Date).getTime()).toBeGreaterThan(
      (before?.updated_at as Date).getTime(),
    );
    expect((after?.created_at as Date).getTime()).toBe((before?.created_at as Date).getTime());
  });

  it('annual_goals : updated_at avance après UPDATE, created_at inchangé', async () => {
    const u = await mkUser('a@example.fr');
    const d = await mkDomain(u);
    const id = await mkGoal(u, d);
    const [before] = await q(
      pool,
      'SELECT created_at, updated_at FROM annual_goals WHERE id = $1',
      [id],
    );
    await new Promise((r) => setTimeout(r, 25));
    await pool.query('UPDATE annual_goals SET progress = 50 WHERE id = $1', [id]);
    const [after] = await q(pool, 'SELECT created_at, updated_at FROM annual_goals WHERE id = $1', [
      id,
    ]);
    expect((after?.updated_at as Date).getTime()).toBeGreaterThan(
      (before?.updated_at as Date).getTime(),
    );
    expect((after?.created_at as Date).getTime()).toBe((before?.created_at as Date).getTime());
  });
});

describe('index et contraintes nommés (structure)', () => {
  it.each([
    ['life_domains', 'life_domains_user_id_idx', /\(user_id\)/],
    ['life_domains', 'life_domains_user_id_id_uq', /UNIQUE.*\(user_id, id\)/],
    ['life_domains', 'life_domains_user_id_position_idx', /\(user_id, "?position"?\)/],
    ['annual_goals', 'annual_goals_user_id_idx', /\(user_id\)/],
    ['annual_goals', 'annual_goals_user_id_year_status_idx', /\(user_id, "?year"?, "?status"?\)/],
    ['annual_goals', 'annual_goals_user_id_domain_id_idx', /\(user_id, domain_id\)/],
  ])('%s : index %s', async (table, name, definition) => {
    const rows = await q(
      pool,
      'SELECT indexdef FROM pg_indexes WHERE schemaname = $1 AND tablename = $2 AND indexname = $3',
      ['public', table, name],
    );
    expect(rows, `index ${name}`).toHaveLength(1);
    expect(String(rows[0]?.indexdef)).toMatch(definition);
  });

  it("pas d'unicité sur le nom ni sur (user_id, position)", async () => {
    const rows = await q(
      pool,
      `SELECT indexdef FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'life_domains'
        AND indexdef ILIKE '%UNIQUE%' AND indexname NOT LIKE '%_pkey'`,
    );
    expect(rows).toHaveLength(1);
    expect(String(rows[0]?.indexdef)).toMatch(/\(user_id, id\)/);
  });

  it('annual_goals_domain_fk : FK composite (user_id, domain_id) vers life_domains(user_id, id), ON DELETE RESTRICT', async () => {
    const rows = await q(
      pool,
      `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint
        WHERE conname = 'annual_goals_domain_fk' AND conrelid = 'public.annual_goals'::regclass`,
    );
    expect(rows).toHaveLength(1);
    const def = String(rows[0]?.def);
    expect(def).toMatch(
      /FOREIGN KEY \(user_id, domain_id\) REFERENCES life_domains\(user_id, id\)/,
    );
    expect(def).toMatch(/ON DELETE RESTRICT/);
  });

  it.each(['life_domains', 'annual_goals'])(
    '%s : FK user_id vers users en cascade',
    async (table) => {
      const rows = await q(
        pool,
        `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint
        WHERE conrelid = $1::regclass AND contype = 'f' AND confrelid = 'public.users'::regclass`,
        [`public.${table}`],
      );
      expect(rows).toHaveLength(1);
      expect(String(rows[0]?.def)).toMatch(/ON DELETE CASCADE/);
    },
  );

  it.each([
    'life_domains_name_ck',
    'life_domains_emoji_ck',
    'life_domains_position_ck',
    'annual_goals_year_ck',
    'annual_goals_title_ck',
    'annual_goals_description_ck',
    'annual_goals_progress_ck',
    'annual_goals_status_ck',
    'annual_goals_image_path_ck',
  ])('CHECK %s existe', async (name) => {
    const rows = await q(pool, "SELECT 1 FROM pg_constraint WHERE conname = $1 AND contype = 'c'", [
      name,
    ]);
    expect(rows).toHaveLength(1);
  });
});

describe('parité domaine / base (ADR 0011)', () => {
  const checkDef = async (name: string): Promise<string> => {
    const rows = await q(
      pool,
      'SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = $1',
      [name],
    );
    return String(rows[0]?.def);
  };

  it('le CHECK du statut liste exactement GOAL_STATUSES', async () => {
    const def = await checkDef('annual_goals_status_ck');
    const found = [...def.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]).sort();
    expect(found).toEqual([...GOAL_STATUSES].sort());
  });

  it('le CHECK de progression reprend PROGRESS_MIN et PROGRESS_MAX', async () => {
    const def = await checkDef('annual_goals_progress_ck');
    expect(def).toContain(String(PROGRESS_MIN));
    expect(def).toContain(String(PROGRESS_MAX));
  });

  it("le CHECK de l'année reprend YEAR_MIN et YEAR_MAX", async () => {
    const def = await checkDef('annual_goals_year_ck');
    expect(def).toContain(String(YEAR_MIN));
    expect(def).toContain(String(YEAR_MAX));
  });

  it("chaque domaine par défaut respecte les CHECK du nom et de l'emoji", async () => {
    const u = await mkUser('a@example.fr');
    for (const [i, d] of DEFAULT_LIFE_DOMAINS.entries()) {
      expect(
        await sqlState(() => mkDomain(u, { name: d.name, emoji: d.emoji, position: i })),
      ).toBeNull();
    }
    expect(await count('life_domains', 'user_id = $1', [u])).toBe(DEFAULT_LIFE_DOMAINS.length);
  });
});
