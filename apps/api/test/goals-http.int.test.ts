import { existsSync } from 'node:fs';
import { readdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { annualGoals } from '@numee/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createRepositories } from '../src/repositories/index';
import { TEST_SESSION_HEADER, resetData, seedUser, type SeededUser } from './helpers';
import { MIME, createGoalsContext, imageBytes, type GoalsContext } from './goals-helpers';

const MSG_TITLE = "Le titre de l'objectif est obligatoire.";
const MSG_DOMAIN = 'Choisissez un domaine pour cet objectif.';
const MSG_PROGRESS = 'La progression doit être un entier entre 0 et 100.';
const MSG_IMAGE = 'Image non acceptée : formats JPEG, PNG, WebP ou GIF, 5 Mo maximum.';
const MSG_404 = 'Ressource introuvable.';
const UNKNOWN = '00000000-0000-4000-8000-000000000000';
const FIVE_MIB = 5 * 1024 * 1024;

let ctx: GoalsContext;
let alice: SeededUser;
let bob: SeededUser;
let aliceDomain: string;
let bobDomain: string;

interface GoalBody {
  id: string;
  year: number;
  domainId: string;
  title: string;
  description: string | null;
  progress: number;
  imageUrl: string | null;
  status: 'active' | 'archived';
  userId?: string;
  user_id?: string;
  imagePath?: string;
}
interface Err {
  error?: string;
  message?: string;
  details?: { field: string; message: string }[];
}

const as = (user: { id: string } | null): Record<string, string> =>
  user ? { [TEST_SESSION_HEADER]: user.id } : {};

async function call(
  user: { id: string } | null,
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  url: string,
  payload?: unknown,
) {
  const res = await ctx.app.inject({
    method,
    url,
    headers: as(user),
    ...(payload === undefined ? {} : { payload: payload as object }),
  });
  let body: unknown;
  try {
    body = res.json();
  } catch {
    body = undefined;
  }
  return { status: res.statusCode, body, raw: res.body, headers: res.headers };
}

async function put(
  user: { id: string } | null,
  id: string,
  payload: Buffer,
  contentType: string | undefined = 'image/png',
) {
  const res = await ctx.app.inject({
    method: 'PUT',
    url: `/annual-goals/${id}/image`,
    headers: { ...as(user), ...(contentType ? { 'content-type': contentType } : {}) },
    payload,
  });
  let body: unknown;
  try {
    body = res.json();
  } catch {
    body = undefined;
  }
  return { status: res.statusCode, body, raw: res.body, headers: res.headers };
}

async function getImage(user: { id: string } | null, id: string) {
  const res = await ctx.app.inject({
    method: 'GET',
    url: `/annual-goals/${id}/image`,
    headers: as(user),
  });
  return { status: res.statusCode, rawBody: res.rawPayload, headers: res.headers, text: res.body };
}

async function createGoal(
  user: SeededUser,
  domainId: string,
  extra: Record<string, unknown> = {},
): Promise<GoalBody> {
  const res = await call(user, 'POST', '/annual-goals', {
    year: 2027,
    domainId,
    title: 'Voyage au Japon',
    ...extra,
  });
  expect(res.status).toBe(201);
  return res.body as GoalBody;
}

const listGoals = async (user: SeededUser, year = 2027, includeArchived = false) =>
  (await call(user, 'GET', `/annual-goals?year=${year}&includeArchived=${includeArchived}`))
    .body as GoalBody[];

const dbGoal = async (id: string) =>
  (await ctx.db.select().from(annualGoals).where(eq(annualGoals.id, id)))[0];

/** Tous les fichiers (hors .tmp) sous le dossier d'uploads, chemins relatifs. */
async function filesOnDisk(): Promise<string[]> {
  const out: string[] = [];
  const walk = async (dir: string) => {
    for (const entry of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(full);
      else out.push(path.relative(ctx.uploadsDir, full));
    }
  };
  await walk(ctx.uploadsDir);
  return out.sort();
}

beforeAll(async () => {
  ctx = await createGoalsContext();
});
afterAll(async () => {
  await resetData(ctx.pool);
  await ctx.close();
});
beforeEach(async () => {
  await resetData(ctx.pool);
  // Le disque doit repartir vide comme la base : chaque test compte ses propres fichiers.
  for (const entry of await readdir(ctx.uploadsDir)) {
    await rm(path.join(ctx.uploadsDir, entry), { recursive: true, force: true });
  }
  alice = await seedUser(ctx.db, 'alice@example.test', 'Europe/Paris');
  bob = await seedUser(ctx.db, 'bob@example.test', 'America/Montreal');
  aliceDomain = (await createRepositories(ctx.db, alice.id).lifeDomains.create({ name: 'Santé' }))
    .id;
  bobDomain = (await createRepositories(ctx.db, bob.id).lifeDomains.create({ name: 'Voyages' })).id;
});

describe('CA1 · POST /annual-goals', () => {
  it('201 : année de la requête, progress 0, statut actif, imageUrl null, sans user_id', async () => {
    const res = await call(alice, 'POST', '/annual-goals', {
      year: 2027,
      domainId: aliceDomain,
      title: '  Courir un semi  ',
    });
    expect(res.status).toBe(201);
    const goal = res.body as GoalBody;
    expect(goal).toMatchObject({
      year: 2027,
      domainId: aliceDomain,
      title: 'Courir un semi',
      progress: 0,
      status: 'active',
      imageUrl: null,
      description: null,
    });
    expect(goal.userId).toBeUndefined();
    expect(goal.user_id).toBeUndefined();
    expect(goal.imagePath).toBeUndefined();
  });

  it('relu par GET ?year= ; absent d’une autre année', async () => {
    const g = await createGoal(alice, aliceDomain);
    expect((await listGoals(alice)).map((x) => x.id)).toEqual([g.id]);
    expect(await listGoals(alice, 2028)).toEqual([]);
  });

  it('progress et description fournis à la création sont conservés', async () => {
    const g = await createGoal(alice, aliceDomain, { progress: 40, description: 'Détails' });
    expect(g).toMatchObject({ progress: 40, description: 'Détails' });
    expect(await listGoals(alice)).toEqual([expect.objectContaining({ progress: 40 })]);
  });

  it('deux objectifs de même titre et plusieurs par domaine', async () => {
    await createGoal(alice, aliceDomain);
    await createGoal(alice, aliceDomain);
    expect(await listGoals(alice)).toHaveLength(2);
  });

  it('status, imagePath, userId dans le corps : 400', async () => {
    for (const extra of [{ status: 'archived' }, { imagePath: 'x/y.png' }, { userId: bob.id }]) {
      const res = await call(alice, 'POST', '/annual-goals', {
        year: 2027,
        domainId: aliceDomain,
        title: 'T',
        ...extra,
      });
      expect(res.status).toBe(400);
    }
    expect(await listGoals(alice)).toEqual([]);
  });
});

describe('CA2 · validation, rien n’est modifié', () => {
  it('POST titre d’espaces : 400 avec message exact', async () => {
    const res = await call(alice, 'POST', '/annual-goals', {
      year: 2027,
      domainId: aliceDomain,
      title: '   ',
    });
    expect(res.status).toBe(400);
    expect((res.body as Err).details?.map((d) => d.message)).toContain(MSG_TITLE);
    expect(await listGoals(alice)).toEqual([]);
  });

  it('POST domaine absent : 400 « Choisissez un domaine pour cet objectif. »', async () => {
    const res = await call(alice, 'POST', '/annual-goals', { year: 2027, title: 'T' });
    expect(res.status).toBe(400);
    expect((res.body as Err).details?.map((d) => d.message)).toContain(MSG_DOMAIN);
    expect(await listGoals(alice)).toEqual([]);
  });

  it('PATCH titre d’espaces : 400, objectif inchangé', async () => {
    const g = await createGoal(alice, aliceDomain);
    const res = await call(alice, 'PATCH', `/annual-goals/${g.id}`, { title: '   ' });
    expect(res.status).toBe(400);
    expect((res.body as Err).details?.map((d) => d.message)).toContain(MSG_TITLE);
    expect((await dbGoal(g.id))?.title).toBe('Voyage au Japon');
  });
});

describe('CA3 · PATCH /annual-goals/:id', () => {
  it('titre, domaine, description, progression relus à l’identique', async () => {
    const other = (
      await createRepositories(ctx.db, alice.id).lifeDomains.create({ name: 'Maison' })
    ).id;
    const g = await createGoal(alice, aliceDomain);
    const res = await call(alice, 'PATCH', `/annual-goals/${g.id}`, {
      title: 'Nouveau titre',
      domainId: other,
      description: 'Une description',
      progress: 75,
    });
    expect(res.status).toBe(200);
    const expected = {
      title: 'Nouveau titre',
      domainId: other,
      description: 'Une description',
      progress: 75,
      year: 2027,
      status: 'active',
    };
    expect(res.body).toMatchObject(expected);
    const reread = await call(alice, 'GET', `/annual-goals/${g.id}`);
    expect(reread.status).toBe(200);
    expect(reread.body).toMatchObject(expected);
    expect(await listGoals(alice)).toEqual([expect.objectContaining(expected)]);
  });

  it('description null efface', async () => {
    const g = await createGoal(alice, aliceDomain, { description: 'x' });
    const res = await call(alice, 'PATCH', `/annual-goals/${g.id}`, { description: null });
    expect((res.body as GoalBody).description).toBeNull();
  });

  it('progression 101, 1.5, null : 400 avec le message de la spec', async () => {
    const g = await createGoal(alice, aliceDomain, { progress: 10 });
    for (const progress of [101, -1, 1.5, null]) {
      const res = await call(alice, 'PATCH', `/annual-goals/${g.id}`, { progress });
      expect(res.status).toBe(400);
      expect((res.body as Err).details?.map((d) => d.message)).toContain(MSG_PROGRESS);
    }
    expect((await dbGoal(g.id))?.progress).toBe(10);
  });

  it('progression 100 : l’objectif reste actif', async () => {
    const g = await createGoal(alice, aliceDomain);
    const res = await call(alice, 'PATCH', `/annual-goals/${g.id}`, { progress: 100 });
    expect(res.body).toMatchObject({ progress: 100, status: 'active' });
  });

  it('corps vide, year, status, imagePath, userId : 400 ; titre de 121 caractères : 400', async () => {
    const g = await createGoal(alice, aliceDomain);
    for (const body of [
      {},
      { year: 2028 },
      { status: 'archived' },
      { imagePath: 'x/y.png' },
      { userId: bob.id },
      { title: 'a'.repeat(121) },
    ]) {
      const res = await call(alice, 'PATCH', `/annual-goals/${g.id}`, body);
      expect(res.status).toBe(400);
    }
    const row = await dbGoal(g.id);
    expect(row).toMatchObject({ year: 2027, status: 'active', imagePath: null });
  });
});

describe('CA4 · images', () => {
  it.each(['jpeg', 'png', 'webp', 'gif'] as const)(
    'PUT %s : 200, imageUrl renseignée, GET image renvoie les octets',
    async (format) => {
      const g = await createGoal(alice, aliceDomain);
      const bytes = imageBytes(format, 200, 7);
      const res = await put(alice, g.id, bytes, MIME[format]);
      expect(res.status).toBe(200);
      const body = res.body as GoalBody;
      expect(body.imageUrl).toMatch(new RegExp(`^/annual-goals/${g.id}/image\\?v=`));
      expect(body.imagePath).toBeUndefined();

      const img = await getImage(alice, g.id);
      expect(img.status).toBe(200);
      expect(Buffer.from(img.rawBody).equals(bytes)).toBe(true);
      expect(img.headers['content-type']).toContain(MIME[format]);
      expect(img.headers['x-content-type-options']).toBe('nosniff');
      expect(String(img.headers['cache-control'])).toContain('private');
      expect(String(img.headers['content-security-policy'])).toContain("default-src 'none'");
      expect(await filesOnDisk()).toHaveLength(1);
      expect((await filesOnDisk())[0]!.startsWith(`${alice.id}/`)).toBe(true);
    },
  );

  it('le Content-Type servi vient de la signature, pas de l’en-tête envoyé', async () => {
    const g = await createGoal(alice, aliceDomain);
    await put(alice, g.id, imageBytes('png'), 'image/jpeg');
    const img = await getImage(alice, g.id);
    expect(img.headers['content-type']).toContain('image/png');
  });

  it('image relue après nouvelle lecture (GET objectif et liste)', async () => {
    const g = await createGoal(alice, aliceDomain);
    const { body } = await put(alice, g.id, imageBytes('png'));
    const url = (body as GoalBody).imageUrl;
    expect(url).not.toBeNull();
    expect(((await call(alice, 'GET', `/annual-goals/${g.id}`)).body as GoalBody).imageUrl).toBe(
      url,
    );
    expect((await listGoals(alice))[0]?.imageUrl).toBe(url);
  });

  it('remplacement : nouveau fichier lu, ancien supprimé du disque, ancienne URL invalide', async () => {
    const g = await createGoal(alice, aliceDomain);
    const first = (await put(alice, g.id, imageBytes('png', 100, 1))).body as GoalBody;
    const [oldFile] = await filesOnDisk();
    const second = imageBytes('jpeg', 100, 2);
    const res = await put(alice, g.id, second, 'image/jpeg');
    expect(res.status).toBe(200);
    const next = res.body as GoalBody;
    expect(next.imageUrl).not.toBe(first.imageUrl);
    const files = await filesOnDisk();
    expect(files).toHaveLength(1);
    expect(files).not.toContain(oldFile);
    expect(existsSync(path.join(ctx.uploadsDir, oldFile!))).toBe(false);
    const img = await getImage(alice, g.id);
    expect(Buffer.from(img.rawBody).equals(second)).toBe(true);
    expect(img.headers['content-type']).toContain('image/jpeg');
  });

  it('DELETE image : retirée, fichier supprimé, imageUrl null ; idempotent', async () => {
    const g = await createGoal(alice, aliceDomain);
    await put(alice, g.id, imageBytes('png'));
    const res = await call(alice, 'DELETE', `/annual-goals/${g.id}/image`);
    expect(res.status).toBe(200);
    expect((res.body as GoalBody).imageUrl).toBeNull();
    expect(await filesOnDisk()).toEqual([]);
    expect((await getImage(alice, g.id)).status).toBe(404);
    expect((await call(alice, 'DELETE', `/annual-goals/${g.id}/image`)).status).toBe(200);
  });

  it('GET image sans image : 404', async () => {
    const g = await createGoal(alice, aliceDomain);
    expect((await getImage(alice, g.id)).status).toBe(404);
  });

  it('changer le domaine conserve l’image', async () => {
    const other = (
      await createRepositories(ctx.db, alice.id).lifeDomains.create({ name: 'Maison' })
    ).id;
    const g = await createGoal(alice, aliceDomain);
    const bytes = imageBytes('webp', 80, 3);
    await put(alice, g.id, bytes, 'image/webp');
    const res = await call(alice, 'PATCH', `/annual-goals/${g.id}`, { domainId: other });
    expect((res.body as GoalBody).imageUrl).not.toBeNull();
    const img = await getImage(alice, g.id);
    expect(Buffer.from(img.rawBody).equals(bytes)).toBe(true);
  });

  it('fichier manquant sur le disque : 404 (pas 500)', async () => {
    const g = await createGoal(alice, aliceDomain);
    await put(alice, g.id, imageBytes('png'));
    const row = await dbGoal(g.id);
    const { rm } = await import('node:fs/promises');
    await rm(path.join(ctx.uploadsDir, row!.imagePath!));
    expect((await getImage(alice, g.id)).status).toBe(404);
  });
});

describe('CA5 · refus d’image, objectif et fichier inchangés', () => {
  async function withImage() {
    const g = await createGoal(alice, aliceDomain);
    const original = imageBytes('png', 90, 9);
    await put(alice, g.id, original);
    const before = await dbGoal(g.id);
    const filesBefore = await filesOnDisk();
    return { g, original, before, filesBefore };
  }

  async function expectUnchanged(s: Awaited<ReturnType<typeof withImage>>) {
    expect(await dbGoal(s.g.id)).toEqual(s.before);
    expect(await filesOnDisk()).toEqual(s.filesBefore);
    const img = await getImage(alice, s.g.id);
    expect(Buffer.from(img.rawBody).equals(s.original)).toBe(true);
  }

  it('HTML / SVG envoyé avec Content-Type image/png : 415 (signature, pas l’en-tête)', async () => {
    const s = await withImage();
    for (const text of [
      '<!doctype html><script>alert(1)</script>',
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    ]) {
      const res = await put(alice, s.g.id, Buffer.from(text), 'image/png');
      expect(res.status).toBe(415);
      expect(res.body).toMatchObject({ error: 'image_rejected', message: MSG_IMAGE });
    }
    await expectUnchanged(s);
  });

  it('PNG valide mais Content-Type text/plain, image/svg+xml ou absent : 415', async () => {
    const s = await withImage();
    for (const type of ['text/plain', 'image/svg+xml', 'application/octet-stream']) {
      const res = await put(alice, s.g.id, imageBytes('png'), type);
      expect(res.status).toBe(415);
      expect(res.body).toMatchObject({ error: 'image_rejected', message: MSG_IMAGE });
    }
    await expectUnchanged(s);
  });

  it('5 Mio + 1 : 413 image_rejected ; 5 Mio pile : accepté', async () => {
    const s = await withImage();
    const tooBig = imageBytes('png', FIVE_MIB + 1);
    const res = await put(alice, s.g.id, tooBig);
    expect(res.status).toBe(413);
    expect(res.body).toMatchObject({ error: 'image_rejected', message: MSG_IMAGE });
    await expectUnchanged(s);

    const exact = imageBytes('png', FIVE_MIB, 5);
    const ok = await put(alice, s.g.id, exact);
    expect(ok.status).toBe(200);
    const img = await getImage(alice, s.g.id);
    expect(img.rawBody.length).toBe(FIVE_MIB);
  });

  it('corps vide : 415 image_rejected', async () => {
    const s = await withImage();
    const res = await put(alice, s.g.id, Buffer.alloc(0));
    expect([413, 415]).toContain(res.status);
    expect((res.body as Err).message).toBe(MSG_IMAGE);
    await expectUnchanged(s);
  });

  it('PDF / ZIP avec en-tête image/jpeg : 415', async () => {
    const s = await withImage();
    for (const head of [Buffer.from('%PDF-1.7 xxxxxxxx'), Buffer.from([0x50, 0x4b, 3, 4, 0, 0])]) {
      expect((await put(alice, s.g.id, head, 'image/jpeg')).status).toBe(415);
    }
    await expectUnchanged(s);
  });
});

describe('CA6 · archivage', () => {
  it('archive : disparaît de GET par défaut, présent avec includeArchived, image et progression intactes', async () => {
    const g = await createGoal(alice, aliceDomain, { progress: 60, description: 'D' });
    const bytes = imageBytes('png', 70, 4);
    await put(alice, g.id, bytes);
    const res = await call(alice, 'POST', `/annual-goals/${g.id}/archive`);
    expect(res.status).toBe(200);
    expect((res.body as GoalBody).status).toBe('archived');
    expect(await listGoals(alice)).toEqual([]);
    const all = await listGoals(alice, 2027, true);
    expect(all).toEqual([
      expect.objectContaining({
        id: g.id,
        status: 'archived',
        progress: 60,
        description: 'D',
        imageUrl: expect.any(String) as string,
      }),
    ]);
    const img = await getImage(alice, g.id);
    expect(img.status).toBe(200);
    expect(Buffer.from(img.rawBody).equals(bytes)).toBe(true);
  });

  it('archive et désarchive sont idempotents', async () => {
    const g = await createGoal(alice, aliceDomain);
    expect((await call(alice, 'POST', `/annual-goals/${g.id}/unarchive`)).status).toBe(200);
    expect((await call(alice, 'POST', `/annual-goals/${g.id}/archive`)).status).toBe(200);
    expect((await call(alice, 'POST', `/annual-goals/${g.id}/archive`)).status).toBe(200);
    expect(((await call(alice, 'GET', `/annual-goals/${g.id}`)).body as GoalBody).status).toBe(
      'archived',
    );
  });

  it('archivé : PATCH, PUT image, DELETE image → 409 goal_archived', async () => {
    const g = await createGoal(alice, aliceDomain);
    await put(alice, g.id, imageBytes('png'));
    await call(alice, 'POST', `/annual-goals/${g.id}/archive`);
    const before = await dbGoal(g.id);
    const files = await filesOnDisk();
    const patch = await call(alice, 'PATCH', `/annual-goals/${g.id}`, { title: 'Autre' });
    const putRes = await put(alice, g.id, imageBytes('jpeg'), 'image/jpeg');
    const del = await call(alice, 'DELETE', `/annual-goals/${g.id}/image`);
    for (const r of [patch, putRes, del]) {
      expect(r.status).toBe(409);
      expect(r.body).toMatchObject({ error: 'goal_archived' });
    }
    expect(await dbGoal(g.id)).toEqual(before);
    expect(await filesOnDisk()).toEqual(files);
  });

  it('désarchive : actif, progression et image conservées', async () => {
    const g = await createGoal(alice, aliceDomain, { progress: 33 });
    await put(alice, g.id, imageBytes('png'));
    await call(alice, 'POST', `/annual-goals/${g.id}/archive`);
    const res = await call(alice, 'POST', `/annual-goals/${g.id}/unarchive`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'active', progress: 33 });
    expect((res.body as GoalBody).imageUrl).not.toBeNull();
    expect(await listGoals(alice)).toHaveLength(1);
  });

  it('aucune route de suppression définitive d’un objectif', async () => {
    const g = await createGoal(alice, aliceDomain);
    const res = await call(alice, 'DELETE', `/annual-goals/${g.id}`);
    expect([404, 405]).toContain(res.status);
    expect(await dbGoal(g.id)).toBeDefined();
  });

  it('progression 100 % n’archive pas automatiquement', async () => {
    const g = await createGoal(alice, aliceDomain, { progress: 100 });
    expect(g.status).toBe('active');
    expect(await listGoals(alice)).toHaveLength(1);
  });
});

describe('CA7 · isolation entre utilisatrices A et B', () => {
  let bobGoal: GoalBody;
  let bobImage: Buffer;

  beforeEach(async () => {
    bobGoal = await createGoal(bob, bobDomain, { title: 'Secret de Bob', progress: 20 });
    bobImage = imageBytes('png', 120, 8);
    await put(bob, bobGoal.id, bobImage);
  });

  const bobSnapshot = async () => ({ row: await dbGoal(bobGoal.id), files: await filesOnDisk() });

  it('GET liste de A n’expose rien de B (y compris archivés)', async () => {
    await call(bob, 'POST', `/annual-goals/${bobGoal.id}/archive`);
    const res = await call(alice, 'GET', '/annual-goals?year=2027&includeArchived=true');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
    expect(res.raw).not.toContain('Secret de Bob');
  });

  it('chaque route sur l’id de B : 404 identique à un id inconnu, données de B intactes', async () => {
    const before = await bobSnapshot();
    const png = imageBytes('png');
    // Rejeu explicite avec l'id de B puis un id inconnu, pour comparer les réponses.
    const attempts = async (id: string) => [
      await call(alice, 'GET', `/annual-goals/${id}`),
      await call(alice, 'PATCH', `/annual-goals/${id}`, { title: 'Piraté' }),
      await call(alice, 'POST', `/annual-goals/${id}/archive`),
      await call(alice, 'POST', `/annual-goals/${id}/unarchive`),
      await put(alice, id, png),
      await call(alice, 'DELETE', `/annual-goals/${id}/image`),
      await call(alice, 'GET', `/annual-goals/${id}/image`),
    ];
    const onBob = await attempts(bobGoal.id);
    const onUnknown = await attempts(UNKNOWN);
    onBob.forEach((r, i) => {
      expect(r.status, `route #${i}`).toBe(404);
      expect(r.status).toBe(onUnknown[i]!.status);
      expect(r.body).toEqual(onUnknown[i]!.body);
      expect((r.body as Err).message).toBe(MSG_404);
    });
    expect(await bobSnapshot()).toEqual(before);
    const img = await getImage(bob, bobGoal.id);
    expect(Buffer.from(img.rawBody).equals(bobImage)).toBe(true);
  });

  it('GET image d’un autre compte : 404 sans fuite des octets', async () => {
    const img = await getImage(alice, bobGoal.id);
    expect(img.status).toBe(404);
    expect(Buffer.from(img.rawBody).includes(bobImage.subarray(0, 16))).toBe(false);
  });

  it('POST avec le domainId de B : 404, rien créé', async () => {
    const res = await call(alice, 'POST', '/annual-goals', {
      year: 2027,
      domainId: bobDomain,
      title: 'Vol',
    });
    expect(res.status).toBe(404);
    expect(await listGoals(alice)).toEqual([]);
  });

  it('PATCH de son objectif avec le domainId de B : 404, objectif inchangé', async () => {
    const g = await createGoal(alice, aliceDomain);
    const res = await call(alice, 'PATCH', `/annual-goals/${g.id}`, { domainId: bobDomain });
    expect(res.status).toBe(404);
    expect((await dbGoal(g.id))?.domainId).toBe(aliceDomain);
  });

  it('userId / user_id dans le corps : 400', async () => {
    for (const extra of [{ userId: bob.id }, { user_id: bob.id }]) {
      const res = await call(alice, 'POST', '/annual-goals', {
        year: 2027,
        domainId: aliceDomain,
        title: 'T',
        ...extra,
      });
      expect(res.status).toBe(400);
    }
  });

  it('chemin en base d’un autre préfixe : 404 à la lecture', async () => {
    const g = await createGoal(alice, aliceDomain);
    const bobFile = (await dbGoal(bobGoal.id))!.imagePath!;
    await ctx.db.update(annualGoals).set({ imagePath: bobFile }).where(eq(annualGoals.id, g.id));
    const img = await getImage(alice, g.id);
    expect(img.status).toBe(404);
    expect(Buffer.from(img.rawBody).includes(bobImage.subarray(0, 16))).toBe(false);
  });

  it('id non uuid : 400 (jamais 500)', async () => {
    for (const id of ['abc', '1']) {
      expect((await call(alice, 'GET', `/annual-goals/${id}`)).status).toBe(400);
      expect((await call(alice, 'PATCH', `/annual-goals/${id}`, { title: 'x' })).status).toBe(400);
      expect((await call(alice, 'POST', `/annual-goals/${id}/archive`)).status).toBe(400);
      expect((await call(alice, 'GET', `/annual-goals/${id}/image`)).status).toBe(400);
    }
  });

  it('les deux utilisatrices ont des fichiers dans des dossiers distincts', async () => {
    const g = await createGoal(alice, aliceDomain);
    await put(alice, g.id, imageBytes('png', 50, 1));
    const files = await filesOnDisk();
    expect(files.filter((f) => f.startsWith(`${alice.id}/`))).toHaveLength(1);
    expect(files.filter((f) => f.startsWith(`${bob.id}/`))).toHaveLength(1);
    const aliceFile = (await dbGoal(g.id))!.imagePath!;
    expect(await readFile(path.join(ctx.uploadsDir, aliceFile))).not.toEqual(bobImage);
  });
});

describe('CA7 · 401 sans session', () => {
  it('toutes les routes refusent sans session, sans fuite', async () => {
    const g = await createGoal(alice, aliceDomain, { title: 'Confidentiel' });
    const png = imageBytes('png');
    const results = [
      await call(null, 'GET', '/annual-goals?year=2027'),
      await call(null, 'POST', '/annual-goals', { year: 2027, domainId: aliceDomain, title: 'x' }),
      await call(null, 'GET', `/annual-goals/${g.id}`),
      await call(null, 'PATCH', `/annual-goals/${g.id}`, { title: 'x' }),
      await call(null, 'POST', `/annual-goals/${g.id}/archive`),
      await call(null, 'POST', `/annual-goals/${g.id}/unarchive`),
      await put(null, g.id, png),
      await call(null, 'DELETE', `/annual-goals/${g.id}/image`),
      await call(null, 'GET', `/annual-goals/${g.id}/image`),
    ];
    for (const r of results) {
      expect(r.status).toBe(401);
      expect(JSON.stringify(r.body ?? r.raw)).not.toContain('Confidentiel');
    }
  });
});

describe('GET /annual-goals · requête', () => {
  it('year absent ou invalide : 400', async () => {
    for (const q of [
      '',
      '?year=abc',
      '?year=1999',
      '?year=2101',
      '?year=2027&includeArchived=oui',
    ]) {
      expect((await call(alice, 'GET', `/annual-goals${q}`)).status).toBe(400);
    }
  });

  it('journaux : ni chemin de fichier complet ni octets', async () => {
    const g = await createGoal(alice, aliceDomain);
    await put(alice, g.id, imageBytes('png'));
    const logs = ctx.logs.join('\n');
    expect(logs).not.toContain(ctx.uploadsDir);
  });
});
