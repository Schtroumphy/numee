import { describe, expect, it } from 'vitest';
import {
  GOAL_DESCRIPTION_MAX,
  GOAL_TITLE_MAX,
  LIFE_DOMAIN_EMOJI_MAX,
  LIFE_DOMAIN_NAME_MAX,
  annualGoalSchema,
  createAnnualGoalSchema,
  createLifeDomainSchema,
  lifeDomainSchema,
  reorderLifeDomainsSchema,
  updateAnnualGoalSchema,
  updateLifeDomainSchema,
} from './year.js';
import * as shared from './index.js';

const DOMAIN_ID = '01900000-0000-7000-8000-000000000001';
const UUID_B = '01900000-0000-7000-8000-000000000002';

/** Messages d'erreur d'un résultat `safeParse` en échec. */
function messages(result: { success: boolean; error?: { issues: { message: string }[] } }) {
  expect(result.success).toBe(false);
  return result.error?.issues.map((i) => i.message) ?? [];
}

describe('constantes shared', () => {
  it('valeurs du plan', () => {
    expect(LIFE_DOMAIN_NAME_MAX).toBe(40);
    expect(LIFE_DOMAIN_EMOJI_MAX).toBe(16);
    expect(GOAL_TITLE_MAX).toBe(120);
    expect(GOAL_DESCRIPTION_MAX).toBe(2000);
  });

  it('les schémas sont exportés depuis l’index du paquet', () => {
    expect(shared.createLifeDomainSchema).toBe(createLifeDomainSchema);
    expect(shared.createAnnualGoalSchema).toBe(createAnnualGoalSchema);
    expect(shared.updateAnnualGoalSchema).toBe(updateAnnualGoalSchema);
    expect(shared.reorderLifeDomainsSchema).toBe(reorderLifeDomainsSchema);
  });
});

describe('createLifeDomainSchema', () => {
  it('CA1 · accepte un nom avec emoji', () => {
    const r = createLifeDomainSchema.safeParse({ name: 'Santé', emoji: '🌿' });
    expect(r.success).toBe(true);
    expect(r.data).toEqual({ name: 'Santé', emoji: '🌿' });
  });

  it('CA1 · le nom est rogné', () => {
    expect(createLifeDomainSchema.parse({ name: '  Santé  ' }).name).toBe('Santé');
  });

  it('CA1 · sans emoji : accepté, emoji absent ou nul', () => {
    const r = createLifeDomainSchema.safeParse({ name: 'Santé' });
    expect(r.success).toBe(true);
    expect(r.data?.emoji ?? null).toBeNull();
  });

  it.each([[''], ['   '], ['\t\n']])(
    'CA1 · nom %j refusé : « Le nom du domaine est obligatoire. »',
    (name) => {
      expect(messages(createLifeDomainSchema.safeParse({ name }))).toContain(
        'Le nom du domaine est obligatoire.',
      );
    },
  );

  it('CA1 · nom absent refusé', () => {
    expect(createLifeDomainSchema.safeParse({}).success).toBe(false);
    expect(createLifeDomainSchema.safeParse({ emoji: '🌿' }).success).toBe(false);
  });

  it('CA1 · nom de 41 caractères refusé avec message français, 40 acceptés', () => {
    expect(messages(createLifeDomainSchema.safeParse({ name: 'x'.repeat(41) }))).toContain(
      'Le nom du domaine est trop long (40 caractères maximum).',
    );
    expect(createLifeDomainSchema.safeParse({ name: 'x'.repeat(40) }).success).toBe(true);
  });

  it.each([[''], ['   ']])('CA1 · emoji %j devient null', (emoji) => {
    const r = createLifeDomainSchema.safeParse({ name: 'Santé', emoji });
    expect(r.success).toBe(true);
    expect(r.data?.emoji).toBeNull();
  });

  it('CA1 · emoji null accepté', () => {
    const r = createLifeDomainSchema.safeParse({ name: 'Santé', emoji: null });
    expect(r.success).toBe(true);
    expect(r.data?.emoji).toBeNull();
  });

  it("CA1 · emoji de 17 caractères refusé : « L'emoji est trop long. », 16 acceptés", () => {
    expect(
      messages(createLifeDomainSchema.safeParse({ name: 'S', emoji: 'e'.repeat(17) })),
    ).toContain("L'emoji est trop long.");
    expect(createLifeDomainSchema.safeParse({ name: 'S', emoji: 'e'.repeat(16) }).success).toBe(
      true,
    );
  });

  it.each(['userId', 'user_id', 'id', 'position', 'status', 'imagePath'])(
    'CA7 · champ inconnu %s rejeté (strict)',
    (key) => {
      expect(createLifeDomainSchema.safeParse({ name: 'S', [key]: 'x' }).success).toBe(false);
    },
  );
});

describe('updateLifeDomainSchema', () => {
  it('accepte un champ seul', () => {
    expect(updateLifeDomainSchema.safeParse({ name: 'Nouveau' }).success).toBe(true);
    expect(updateLifeDomainSchema.safeParse({ emoji: '🏡' }).success).toBe(true);
    expect(updateLifeDomainSchema.safeParse({ emoji: null }).success).toBe(true);
  });

  it('refuse un objet vide : « Aucune modification fournie. »', () => {
    expect(messages(updateLifeDomainSchema.safeParse({}))).toContain(
      'Aucune modification fournie.',
    );
  });

  it('applique les mêmes règles que la création', () => {
    expect(messages(updateLifeDomainSchema.safeParse({ name: '   ' }))).toContain(
      'Le nom du domaine est obligatoire.',
    );
    expect(updateLifeDomainSchema.safeParse({ name: 'x'.repeat(41) }).success).toBe(false);
  });

  it.each(['userId', 'user_id', 'id', 'position'])('CA7 · champ %s rejeté', (key) => {
    expect(updateLifeDomainSchema.safeParse({ name: 'S', [key]: 'x' }).success).toBe(false);
  });
});

describe('reorderLifeDomainsSchema', () => {
  it('CA2 · accepte une liste d’UUID distincts', () => {
    expect(reorderLifeDomainsSchema.safeParse({ ids: [DOMAIN_ID, UUID_B] }).success).toBe(true);
  });

  it('CA2 · refuse un doublon : « Liste de domaines invalide. »', () => {
    expect(messages(reorderLifeDomainsSchema.safeParse({ ids: [DOMAIN_ID, DOMAIN_ID] }))).toContain(
      'Liste de domaines invalide.',
    );
  });

  it('CA2 · refuse liste vide, non-UUID, champ absent, champ inconnu', () => {
    expect(reorderLifeDomainsSchema.safeParse({ ids: [] }).success).toBe(false);
    expect(reorderLifeDomainsSchema.safeParse({ ids: ['pas-un-uuid'] }).success).toBe(false);
    expect(reorderLifeDomainsSchema.safeParse({}).success).toBe(false);
    expect(reorderLifeDomainsSchema.safeParse({ ids: [DOMAIN_ID], userId: 'x' }).success).toBe(
      false,
    );
  });
});

describe('createAnnualGoalSchema', () => {
  const valid = { year: 2026, domainId: DOMAIN_ID, title: 'Courir un semi' };

  it('CA3 · accepte année, domaine, titre ; description facultative', () => {
    const r = createAnnualGoalSchema.safeParse(valid);
    expect(r.success).toBe(true);
    expect(r.data).toMatchObject(valid);
    expect(r.data?.description ?? null).toBeNull();
  });

  it('CA3 · le titre est rogné', () => {
    expect(createAnnualGoalSchema.parse({ ...valid, title: '  Semi  ' }).title).toBe('Semi');
  });

  it.each([[''], ['   ']])(
    "CA3 · titre %j refusé : « Le titre de l'objectif est obligatoire. »",
    (title) => {
      expect(messages(createAnnualGoalSchema.safeParse({ ...valid, title }))).toContain(
        "Le titre de l'objectif est obligatoire.",
      );
    },
  );

  it('CA3 · titre absent refusé', () => {
    const sansTitre = { year: valid.year, domainId: valid.domainId };
    expect(createAnnualGoalSchema.safeParse(sansTitre).success).toBe(false);
  });

  it('CA3 · titre de 121 caractères refusé, 120 acceptés', () => {
    expect(createAnnualGoalSchema.safeParse({ ...valid, title: 'x'.repeat(121) }).success).toBe(
      false,
    );
    expect(createAnnualGoalSchema.safeParse({ ...valid, title: 'x'.repeat(120) }).success).toBe(
      true,
    );
  });

  it("CA3 · année absente : « L'année est obligatoire. »", () => {
    const sansAnnee = { domainId: valid.domainId, title: valid.title };
    expect(messages(createAnnualGoalSchema.safeParse(sansAnnee))).toContain(
      "L'année est obligatoire.",
    );
  });

  it.each([1999, 2101, 0, -1])(
    "CA3 · année %s refusée : « L'année doit être comprise entre 2000 et 2100. »",
    (year) => {
      expect(messages(createAnnualGoalSchema.safeParse({ ...valid, year }))).toContain(
        "L'année doit être comprise entre 2000 et 2100.",
      );
    },
  );

  it('CA3 · année 2000 et 2100 acceptées ; décimale, chaîne refusées', () => {
    expect(createAnnualGoalSchema.safeParse({ ...valid, year: 2000 }).success).toBe(true);
    expect(createAnnualGoalSchema.safeParse({ ...valid, year: 2100 }).success).toBe(true);
    expect(createAnnualGoalSchema.safeParse({ ...valid, year: 2026.5 }).success).toBe(false);
    expect(createAnnualGoalSchema.safeParse({ ...valid, year: '2026' }).success).toBe(false);
  });

  it('CA3 · domaine absent : « Choisissez un domaine pour cet objectif. »', () => {
    const sansDomaine = { year: valid.year, title: valid.title };
    expect(messages(createAnnualGoalSchema.safeParse(sansDomaine))).toContain(
      'Choisissez un domaine pour cet objectif.',
    );
  });

  it('CA3 · domaine non UUID refusé', () => {
    expect(createAnnualGoalSchema.safeParse({ ...valid, domainId: 'abc' }).success).toBe(false);
  });

  it('CA3 · description vide ou espaces → null ; null accepté ; 2001 caractères refusés, 2000 acceptés', () => {
    expect(createAnnualGoalSchema.parse({ ...valid, description: '   ' }).description).toBeNull();
    expect(createAnnualGoalSchema.parse({ ...valid, description: '' }).description).toBeNull();
    expect(createAnnualGoalSchema.parse({ ...valid, description: null }).description).toBeNull();
    expect(createAnnualGoalSchema.parse({ ...valid, description: ' texte ' }).description).toBe(
      'texte',
    );
    expect(
      createAnnualGoalSchema.safeParse({ ...valid, description: 'x'.repeat(2001) }).success,
    ).toBe(false);
    expect(
      createAnnualGoalSchema.safeParse({ ...valid, description: 'x'.repeat(2000) }).success,
    ).toBe(true);
  });

  it.each([
    'progress',
    'status',
    'imagePath',
    'image_path',
    'userId',
    'user_id',
    'id',
    'createdAt',
  ])('CA3/CA7 · champ %s rejeté à la création (strict)', (key) => {
    expect(createAnnualGoalSchema.safeParse({ ...valid, [key]: 'x' }).success).toBe(false);
  });
});

describe('updateAnnualGoalSchema', () => {
  const MSG = 'La progression doit être un entier entre 0 et 100.';

  it.each([0, 1, 50, 100])('CA4 · progression %s acceptée', (progress) => {
    expect(updateAnnualGoalSchema.safeParse({ progress }).success).toBe(true);
  });

  it.each([-1, 101, 12.5])('CA4 · progression %s refusée avec le message français', (progress) => {
    expect(messages(updateAnnualGoalSchema.safeParse({ progress }))).toContain(MSG);
  });

  it('CA4 · progression en chaîne, NaN ou Infinity refusée', () => {
    for (const progress of ['5', NaN, Infinity, null]) {
      expect(updateAnnualGoalSchema.safeParse({ progress }).success).toBe(false);
    }
  });

  it('accepte une mise à jour partielle de chaque champ autorisé', () => {
    expect(updateAnnualGoalSchema.safeParse({ title: 'Nouveau' }).success).toBe(true);
    expect(updateAnnualGoalSchema.safeParse({ year: 2027 }).success).toBe(true);
    expect(updateAnnualGoalSchema.safeParse({ domainId: DOMAIN_ID }).success).toBe(true);
    expect(updateAnnualGoalSchema.safeParse({ description: null }).success).toBe(true);
  });

  it('applique les règles de création : titre vide, année hors bornes', () => {
    expect(messages(updateAnnualGoalSchema.safeParse({ title: '  ' }))).toContain(
      "Le titre de l'objectif est obligatoire.",
    );
    expect(updateAnnualGoalSchema.safeParse({ year: 1999 }).success).toBe(false);
    expect(updateAnnualGoalSchema.safeParse({ domainId: 'x' }).success).toBe(false);
  });

  it.each([
    'status',
    'imagePath',
    'image_path',
    'userId',
    'user_id',
    'id',
    'createdAt',
    'updatedAt',
  ])(
    'CA5/CA7/CA8 · champ %s rejeté (strict : statut et image passent par archive/image)',
    (key) => {
      expect(updateAnnualGoalSchema.safeParse({ title: 'T', [key]: 'x' }).success).toBe(false);
    },
  );
});

describe('schémas de sortie', () => {
  const now = '2026-12-16T10:00:00.000Z';

  it('lifeDomainSchema : forme publique sans user_id', () => {
    const r = lifeDomainSchema.safeParse({
      id: DOMAIN_ID,
      name: 'Santé',
      emoji: null,
      position: 0,
      createdAt: now,
      updatedAt: now,
    });
    expect(r.success).toBe(true);
    expect(
      lifeDomainSchema.safeParse({
        id: DOMAIN_ID,
        name: 'S',
        emoji: null,
        position: 1.5,
        createdAt: now,
        updatedAt: now,
      }).success,
    ).toBe(false);
  });

  it('annualGoalSchema : forme publique, statut limité à active | archived', () => {
    const goal = {
      id: DOMAIN_ID,
      year: 2026,
      domainId: UUID_B,
      title: 'T',
      description: null,
      progress: 0,
      imageUrl: null,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    };
    expect(annualGoalSchema.safeParse(goal).success).toBe(true);
    expect(
      annualGoalSchema.safeParse({
        ...goal,
        status: 'archived',
        imageUrl: '/annual-goals/x/image?v=1',
      }).success,
    ).toBe(true);
    expect(annualGoalSchema.safeParse({ ...goal, status: 'done' }).success).toBe(false);
    expect(annualGoalSchema.safeParse({ ...goal, progress: 12.5 }).success).toBe(false);
  });
});

describe('longueurs en points de code Unicode (comme char_length SQL)', () => {
  // Famille (7 points de code) + drapeau arc-en-ciel (4) = 11 points de code, 17 unités UTF-16.
  const ZWJ_EMOJI = '👨‍👩‍👧‍👦🏳️‍🌈';

  it('le jeu de test : 11 points de code, plus de 16 unités UTF-16', () => {
    expect([...ZWJ_EMOJI]).toHaveLength(11);
    expect(ZWJ_EMOJI.length).toBeGreaterThan(LIFE_DOMAIN_EMOJI_MAX);
  });

  it('emoji ZWJ de 11 points de code accepté (≤ 16), 17 points de code refusé', () => {
    const ok = createLifeDomainSchema.safeParse({ name: 'Santé', emoji: ZWJ_EMOJI });
    expect(ok.success && ok.data.emoji).toBe(ZWJ_EMOJI);
    const tooLong = createLifeDomainSchema.safeParse({ name: 'Santé', emoji: '😀'.repeat(17) });
    expect(messages(tooLong)).toEqual(["L'emoji est trop long."]);
    expect(createLifeDomainSchema.safeParse({ name: 'S', emoji: '😀'.repeat(16) }).success).toBe(
      true,
    );
  });

  it('nom : 40 emojis acceptés, 41 refusés', () => {
    expect(
      createLifeDomainSchema.safeParse({ name: '😀'.repeat(LIFE_DOMAIN_NAME_MAX) }).success,
    ).toBe(true);
    expect(
      createLifeDomainSchema.safeParse({ name: '😀'.repeat(LIFE_DOMAIN_NAME_MAX + 1) }).success,
    ).toBe(false);
  });

  it('titre et description comptés en points de code', () => {
    const base = { year: 2026, domainId: DOMAIN_ID };
    expect(
      createAnnualGoalSchema.safeParse({ ...base, title: '😀'.repeat(GOAL_TITLE_MAX) }).success,
    ).toBe(true);
    expect(
      createAnnualGoalSchema.safeParse({ ...base, title: '😀'.repeat(GOAL_TITLE_MAX + 1) }).success,
    ).toBe(false);
    expect(
      createAnnualGoalSchema.safeParse({
        ...base,
        title: 'T',
        description: '😀'.repeat(GOAL_DESCRIPTION_MAX),
      }).success,
    ).toBe(true);
    expect(
      createAnnualGoalSchema.safeParse({
        ...base,
        title: 'T',
        description: '😀'.repeat(GOAL_DESCRIPTION_MAX + 1),
      }).success,
    ).toBe(false);
  });

  it('écart documenté avec btrim : Zod retire aussi NBSP, un nom de NBSP seuls est refusé', () => {
    expect(createLifeDomainSchema.safeParse({ name: '  ' }).success).toBe(false);
  });
});

describe('caractère nul (U+0000)', () => {
  it.each([
    ['nom', () => createLifeDomainSchema.safeParse({ name: 'a\0b' }), 'Le nom du domaine'],
    ['emoji', () => createLifeDomainSchema.safeParse({ name: 'A', emoji: '\0' }), "L'emoji"],
    [
      'titre',
      () => createAnnualGoalSchema.safeParse({ year: 2026, domainId: DOMAIN_ID, title: 'a\0b' }),
      "Le titre de l'objectif",
    ],
    [
      'description',
      () =>
        createAnnualGoalSchema.safeParse({
          year: 2026,
          domainId: DOMAIN_ID,
          title: 'T',
          description: 'a\0b',
        }),
      'La description',
    ],
  ])('%s refusé avec un message en français', (_label, parse, subject) => {
    expect(messages(parse())).toContain(`${subject} ne peut pas contenir de caractère nul.`);
  });
});
