import { describe, expect, it } from 'vitest';
import {
  annualGoalListSchema,
  annualGoalSchema,
  createAnnualGoalSchema,
  goalParamsSchema,
  listGoalsQuerySchema,
  updateGoalBodySchema,
} from './year.js';

const DOMAIN_ID = '01900000-0000-7000-8000-000000000001';
const MSG_TITLE = "Le titre de l'objectif est obligatoire.";
const MSG_DOMAIN = 'Choisissez un domaine pour cet objectif.';
const MSG_PROGRESS = 'La progression doit être un entier entre 0 et 100.';

function messages(result: { success: boolean; error?: { issues: { message: string }[] } }) {
  expect(result.success).toBe(false);
  return result.error?.issues.map((i) => i.message) ?? [];
}

describe('CA1 · createAnnualGoalSchema', () => {
  const base = { year: 2027, domainId: DOMAIN_ID, title: 'Voyage au Japon' };

  it('titre + domaine + année suffisent ; progress est facultatif', () => {
    expect(createAnnualGoalSchema.safeParse(base).success).toBe(true);
    const withProgress = createAnnualGoalSchema.safeParse({ ...base, progress: 40 });
    expect(withProgress.success).toBe(true);
    expect(withProgress.data).toMatchObject({ progress: 40 });
  });

  it('status, imagePath, userId et champs inconnus sont refusés', () => {
    for (const extra of [{ status: 'archived' }, { imagePath: 'x/y.png' }, { userId: 'u' }]) {
      expect(createAnnualGoalSchema.safeParse({ ...base, ...extra }).success).toBe(false);
    }
  });
});

describe('CA2 · messages de la spec', () => {
  const base = { year: 2027, domainId: DOMAIN_ID, title: 'T' };

  it('titre vide ou d’espaces', () => {
    expect(messages(createAnnualGoalSchema.safeParse({ ...base, title: '' }))).toContain(MSG_TITLE);
    expect(messages(createAnnualGoalSchema.safeParse({ ...base, title: '   ' }))).toContain(
      MSG_TITLE,
    );
  });

  it('titre absent', () => {
    const rest: Record<string, unknown> = { ...base };
    delete rest['title'];
    expect(messages(createAnnualGoalSchema.safeParse(rest))).toContain(MSG_TITLE);
  });

  it('domaine absent ou mal formé', () => {
    const rest: Record<string, unknown> = { ...base };
    delete rest['domainId'];
    expect(messages(createAnnualGoalSchema.safeParse(rest))).toContain(MSG_DOMAIN);
    expect(messages(createAnnualGoalSchema.safeParse({ ...base, domainId: 'abc' }))).toContain(
      MSG_DOMAIN,
    );
    expect(messages(createAnnualGoalSchema.safeParse({ ...base, domainId: '' }))).toContain(
      MSG_DOMAIN,
    );
  });

  it('modification : titre d’espaces et domaine mal formé', () => {
    expect(messages(updateGoalBodySchema.safeParse({ title: '   ' }))).toContain(MSG_TITLE);
    expect(messages(updateGoalBodySchema.safeParse({ domainId: 'x' }))).toContain(MSG_DOMAIN);
  });
});

describe('CA3 · progression et modification', () => {
  it('progression hors 0-100 ou non entière : message exact', () => {
    for (const progress of [-1, 101, 1.5, '12', null]) {
      expect(messages(updateGoalBodySchema.safeParse({ progress }))).toContain(MSG_PROGRESS);
    }
    for (const progress of [0, 1, 99, 100]) {
      expect(updateGoalBodySchema.safeParse({ progress }).success).toBe(true);
    }
  });

  it('création : progression invalide refusée avec le même message', () => {
    const base = { year: 2027, domainId: DOMAIN_ID, title: 'T' };
    expect(messages(createAnnualGoalSchema.safeParse({ ...base, progress: 101 }))).toContain(
      MSG_PROGRESS,
    );
    expect(messages(createAnnualGoalSchema.safeParse({ ...base, progress: 2.5 }))).toContain(
      MSG_PROGRESS,
    );
  });

  it('corps vide : « Aucune modification fournie. »', () => {
    expect(messages(updateGoalBodySchema.safeParse({}))).toContain('Aucune modification fournie.');
  });

  it('year, status, imagePath, userId interdits dans le corps', () => {
    for (const extra of [
      { year: 2028 },
      { status: 'archived' },
      { imagePath: 'a/b.png' },
      { userId: 'u' },
    ]) {
      expect(updateGoalBodySchema.safeParse({ title: 'T', ...extra }).success).toBe(false);
    }
  });

  it('description null efface ; titre de 121 caractères refusé', () => {
    expect(updateGoalBodySchema.safeParse({ description: null }).success).toBe(true);
    expect(updateGoalBodySchema.safeParse({ title: 'a'.repeat(120) }).success).toBe(true);
    expect(updateGoalBodySchema.safeParse({ title: 'a'.repeat(121) }).success).toBe(false);
    expect(updateGoalBodySchema.safeParse({ description: 'a'.repeat(2001) }).success).toBe(false);
  });
});

describe('CA7 · paramètres et requête', () => {
  it('goalParamsSchema : uuid obligatoire, strict', () => {
    expect(goalParamsSchema.safeParse({ id: DOMAIN_ID }).success).toBe(true);
    expect(goalParamsSchema.safeParse({ id: 'abc' }).success).toBe(false);
    expect(goalParamsSchema.safeParse({ id: '1' }).success).toBe(false);
    expect(goalParamsSchema.safeParse({ id: DOMAIN_ID, x: 1 }).success).toBe(false);
  });

  it('listGoalsQuerySchema : year obligatoire (2000..2100, coercé), includeArchived défaut false', () => {
    expect(listGoalsQuerySchema.parse({ year: '2027' })).toEqual({
      year: 2027,
      includeArchived: false,
    });
    expect(listGoalsQuerySchema.parse({ year: '2027', includeArchived: 'true' })).toEqual({
      year: 2027,
      includeArchived: true,
    });
    expect(listGoalsQuerySchema.safeParse({}).success).toBe(false);
    expect(listGoalsQuerySchema.safeParse({ year: '1999' }).success).toBe(false);
    expect(listGoalsQuerySchema.safeParse({ year: '2101' }).success).toBe(false);
    expect(listGoalsQuerySchema.safeParse({ year: '20.5' }).success).toBe(false);
    expect(listGoalsQuerySchema.safeParse({ year: 'abc' }).success).toBe(false);
    expect(listGoalsQuerySchema.safeParse({ year: '2027', includeArchived: 'oui' }).success).toBe(
      false,
    );
    expect(listGoalsQuerySchema.safeParse({ year: '2027', userId: 'u' }).success).toBe(false);
  });
});

describe('CA4 · sortie : imageUrl remplace imagePath', () => {
  const out = {
    id: 'g1',
    year: 2027,
    domainId: 'd1',
    title: 'T',
    description: null,
    progress: 0,
    imageUrl: null,
    status: 'active',
    createdAt: '2027-01-01T00:00:00.000Z',
    updatedAt: '2027-01-01T00:00:00.000Z',
  };

  it('accepte imageUrl null ou chaîne', () => {
    expect(annualGoalSchema.safeParse(out).success).toBe(true);
    expect(
      annualGoalSchema.safeParse({ ...out, imageUrl: '/annual-goals/g1/image?v=abc' }).success,
    ).toBe(true);
  });

  it('n’expose pas imagePath', () => {
    const parsed = annualGoalSchema.parse({ ...out, imagePath: 'u/x.png' });
    expect('imagePath' in parsed).toBe(false);
  });

  it('liste', () => {
    expect(annualGoalListSchema.safeParse([out, out]).success).toBe(true);
    expect(annualGoalListSchema.safeParse([{ ...out, status: 'done' }]).success).toBe(false);
  });
});
