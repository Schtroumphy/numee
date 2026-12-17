import { z } from 'zod';

/**
 * Bornes de l'année, répétées depuis `@numee/domain` (devDependency de ce paquet) ;
 * un test de parité garantit l'égalité.
 */
export const LIFE_DOMAIN_NAME_MAX = 40;
export const LIFE_DOMAIN_EMOJI_MAX = 16;
export const GOAL_TITLE_MAX = 120;
export const GOAL_DESCRIPTION_MAX = 2000;
export const GOAL_PROGRESS_MIN = 0;
export const GOAL_PROGRESS_MAX = 100;
export const GOAL_YEAR_MIN = 2000;
export const GOAL_YEAR_MAX = 2100;
export const GOAL_STATUS_VALUES = ['active', 'archived'] as const;

/**
 * Longueur en points de code Unicode, comme `char_length` de Postgres (et non en unités UTF-16 :
 * un emoji hors plan de base compterait pour 2).
 */
const codePoints = (value: string): number => [...value].length;

/** Refus du caractère NUL (U+0000) : Postgres ne sait pas le stocker dans un `text`. */
const hasNoNul = (value: string): boolean => !value.includes('\0');
const nulMessage = (label: string): string => `${label} ne peut pas contenir de caractère nul.`;

const yearMessage = `L'année doit être comprise entre ${GOAL_YEAR_MIN} et ${GOAL_YEAR_MAX}.`;
const progressMessage = `La progression doit être un entier entre ${GOAL_PROGRESS_MIN} et ${GOAL_PROGRESS_MAX}.`;

/**
 * `trim()` de Zod retire tout espace Unicode (NBSP, U+2028…) alors que le CHECK SQL ne `btrim`
 * que ` \t\r\n` : Zod est donc plus strict que la base (une valeur faite de NBSP est refusée ici,
 * acceptée en SQL). Écart accepté, la base reste le filet de sécurité (ADR 0011 §6).
 */
const domainName = z
  .string()
  .trim()
  .min(1, 'Le nom du domaine est obligatoire.')
  .refine(hasNoNul, nulMessage('Le nom du domaine'))
  .refine(
    (value) => codePoints(value) <= LIFE_DOMAIN_NAME_MAX,
    `Le nom du domaine est trop long (${LIFE_DOMAIN_NAME_MAX} caractères maximum).`,
  );

/** Emoji facultatif : vide ou espaces → `null`. */
const emoji = z
  .string()
  .trim()
  .refine(hasNoNul, nulMessage("L'emoji"))
  .refine((value) => codePoints(value) <= LIFE_DOMAIN_EMOJI_MAX, "L'emoji est trop long.")
  .transform((value) => (value === '' ? null : value))
  .nullable();

const year = z
  .number({ error: "L'année est obligatoire." })
  .int(yearMessage)
  .min(GOAL_YEAR_MIN, yearMessage)
  .max(GOAL_YEAR_MAX, yearMessage);

const domainId = z.uuid({ error: 'Choisissez un domaine pour cet objectif.' });

const title = z
  .string({ error: "Le titre de l'objectif est obligatoire." })
  .trim()
  .min(1, "Le titre de l'objectif est obligatoire.")
  .refine(hasNoNul, nulMessage("Le titre de l'objectif"))
  .refine(
    (value) => codePoints(value) <= GOAL_TITLE_MAX,
    `Le titre est trop long (${GOAL_TITLE_MAX} caractères maximum).`,
  );

const description = z
  .string()
  .trim()
  .refine(hasNoNul, nulMessage('La description'))
  .refine(
    (value) => codePoints(value) <= GOAL_DESCRIPTION_MAX,
    `La description est trop longue (${GOAL_DESCRIPTION_MAX} caractères maximum).`,
  )
  .transform((value) => (value === '' ? null : value))
  .nullable();

const progress = z
  .number({ error: progressMessage })
  .int(progressMessage)
  .min(GOAL_PROGRESS_MIN, progressMessage)
  .max(GOAL_PROGRESS_MAX, progressMessage);

/** Domaine de vie tel que renvoyé par l'API (sans `user_id`). */
export const lifeDomainSchema = z.object({
  id: z.string(),
  name: z.string(),
  emoji: z.string().nullable(),
  position: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type LifeDomainOutput = z.infer<typeof lifeDomainSchema>;

/** Création : `userId`, `position`, `id` et tout champ inconnu sont rejetés. */
export const createLifeDomainSchema = z
  .object({
    name: domainName,
    emoji: emoji.optional(),
  })
  .strict();

export type CreateLifeDomainInput = z.infer<typeof createLifeDomainSchema>;

export const updateLifeDomainSchema = z
  .object({
    name: domainName,
    emoji,
  })
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'Aucune modification fournie.');

export type UpdateLifeDomainInput = z.infer<typeof updateLifeDomainSchema>;

export const reorderLifeDomainsSchema = z
  .object({
    ids: z.array(z.uuid()).min(1),
  })
  .strict()
  .refine((value) => new Set(value.ids).size === value.ids.length, 'Liste de domaines invalide.');

export type ReorderLifeDomainsInput = z.infer<typeof reorderLifeDomainsSchema>;

export const lifeDomainListSchema = z.array(lifeDomainSchema);

export type LifeDomainListOutput = z.infer<typeof lifeDomainListSchema>;

/** Paramètre `:id` des routes de domaine : un identifiant mal formé est refusé en 400 (jamais 500). */
export const lifeDomainParamsSchema = z
  .object({ id: z.uuid({ error: 'Identifiant de domaine invalide.' }) })
  .strict();

export type LifeDomainParams = z.infer<typeof lifeDomainParamsSchema>;

/** Suppression : `moveGoalsTo` désigne le domaine qui recevra les objectifs. */
export const deleteLifeDomainQuerySchema = z
  .object({ moveGoalsTo: z.uuid({ error: 'Identifiant de domaine invalide.' }).optional() })
  .strict();

export type DeleteLifeDomainQuery = z.infer<typeof deleteLifeDomainQuerySchema>;

/** Objectif annuel tel que renvoyé par l'API (sans `user_id`). */
export const annualGoalSchema = z.object({
  id: z.string(),
  year: z.number().int(),
  domainId: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  progress: z.number().int(),
  /** URL relative à l'API (`/annual-goals/:id/image?v=…`) ou `null` ; jamais le chemin disque. */
  imageUrl: z.string().nullable(),
  status: z.enum(GOAL_STATUS_VALUES),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type AnnualGoalOutput = z.infer<typeof annualGoalSchema>;

export const annualGoalListSchema = z.array(annualGoalSchema);

export type AnnualGoalListOutput = z.infer<typeof annualGoalListSchema>;

/** Création : statut `active`, sans image (refusés en entrée) ; progression facultative (défaut 0). */
export const createAnnualGoalSchema = z
  .object({
    year,
    domainId,
    title,
    description: description.optional(),
    progress: progress.optional(),
  })
  .strict();

export type CreateAnnualGoalInput = z.infer<typeof createAnnualGoalSchema>;

export const updateAnnualGoalSchema = z
  .object({
    year,
    domainId,
    title,
    description,
    progress,
  })
  .partial()
  .strict();

export type UpdateAnnualGoalInput = z.infer<typeof updateAnnualGoalSchema>;

/** Paramètre `:id` des routes d'objectif : un identifiant mal formé est refusé en 400 (jamais 500). */
export const goalParamsSchema = z
  .object({ id: z.uuid({ error: "Identifiant d'objectif invalide." }) })
  .strict();

export type GoalParams = z.infer<typeof goalParamsSchema>;

/** Liste : `year` obligatoire (pas d'horloge serveur), archivés exclus par défaut. */
export const listGoalsQuerySchema = z
  .object({
    year: z.coerce
      .number({ error: yearMessage })
      .int(yearMessage)
      .min(GOAL_YEAR_MIN, yearMessage)
      .max(GOAL_YEAR_MAX, yearMessage),
    includeArchived: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
  })
  .strict();

export type ListGoalsQuery = z.infer<typeof listGoalsQuerySchema>;

/** Corps de PATCH : `year` n'est pas modifiable ici (xt2.6) ; au moins un champ. */
export const updateGoalBodySchema = updateAnnualGoalSchema
  .omit({ year: true })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'Aucune modification fournie.');

export type UpdateGoalBody = z.infer<typeof updateGoalBodySchema>;
