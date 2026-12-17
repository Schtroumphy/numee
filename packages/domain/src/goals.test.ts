import { describe, expect, it } from 'vitest';
import {
  GOAL_IMAGE_FORMATS,
  GOAL_IMAGE_MAX_BYTES,
  GOAL_IMAGE_META,
  canModifyGoal,
  checkGoalImage,
  detectImageFormat,
  groupGoalsByDomain,
  isValidProgress,
} from './index.js';

const bytes = (...values: number[]) => Uint8Array.from(values);
const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));

const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0);
const JPEG = bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1);
const GIF87 = bytes(...ascii('GIF87a'), 1, 0, 1, 0);
const GIF89 = bytes(...ascii('GIF89a'), 1, 0, 1, 0);
const WEBP = bytes(...ascii('RIFF'), 0x10, 0, 0, 0, ...ascii('WEBP'), ...ascii('VP8 '));

describe('CA4 · detectImageFormat (signature réelle)', () => {
  it('reconnaît JPEG, PNG, WebP et GIF (87a et 89a)', () => {
    expect(detectImageFormat(JPEG)).toBe('jpeg');
    expect(detectImageFormat(PNG)).toBe('png');
    expect(detectImageFormat(WEBP)).toBe('webp');
    expect(detectImageFormat(GIF87)).toBe('gif');
    expect(detectImageFormat(GIF89)).toBe('gif');
  });

  it('CA5 · refuse PNG tronqué, RIFF sans WEBP, GIF8 sans 7a/9a', () => {
    expect(detectImageFormat(PNG.slice(0, 5))).toBeNull();
    expect(detectImageFormat(bytes(...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WAVE')))).toBeNull();
    expect(detectImageFormat(bytes(...ascii('GIF8'), ...ascii('8a'), 0, 0))).toBeNull();
    expect(detectImageFormat(bytes(...ascii('GIF8')))).toBeNull();
  });

  it('CA5 · refuse SVG, HTML, PDF, ZIP, vide', () => {
    expect(
      detectImageFormat(bytes(...ascii('<svg xmlns="http://www.w3.org/2000/svg"/>'))),
    ).toBeNull();
    expect(detectImageFormat(bytes(...ascii('<?xml version="1.0"?><svg/>')))).toBeNull();
    expect(detectImageFormat(bytes(...ascii('<!doctype html><html></html>')))).toBeNull();
    expect(detectImageFormat(bytes(...ascii('%PDF-1.7 xxxx')))).toBeNull();
    expect(detectImageFormat(bytes(0x50, 0x4b, 0x03, 0x04, 0, 0, 0, 0, 0, 0, 0, 0))).toBeNull();
    expect(detectImageFormat(new Uint8Array(0))).toBeNull();
  });

  it('méta : un type MIME et une extension par format', () => {
    expect([...GOAL_IMAGE_FORMATS]).toEqual(['jpeg', 'png', 'webp', 'gif']);
    expect(GOAL_IMAGE_META.png.mime).toBe('image/png');
    expect(GOAL_IMAGE_META.jpeg.mime).toBe('image/jpeg');
    expect(GOAL_IMAGE_META.webp.mime).toBe('image/webp');
    expect(GOAL_IMAGE_META.gif.mime).toBe('image/gif');
    for (const f of GOAL_IMAGE_FORMATS) expect(GOAL_IMAGE_META[f].ext).toMatch(/^[a-z]+$/);
  });
});

describe('CA5 · checkGoalImage', () => {
  it('5 Mio exactement : accepté', () => {
    expect(GOAL_IMAGE_MAX_BYTES).toBe(5 * 1024 * 1024);
    expect(checkGoalImage(PNG, GOAL_IMAGE_MAX_BYTES)).toEqual({ ok: true, format: 'png' });
  });

  it('5 Mio + 1 : refusé (too_large)', () => {
    expect(checkGoalImage(PNG, GOAL_IMAGE_MAX_BYTES + 1)).toEqual({
      ok: false,
      reason: 'too_large',
    });
  });

  it('la taille par défaut est celle du tampon', () => {
    expect(checkGoalImage(PNG)).toEqual({ ok: true, format: 'png' });
    const big = new Uint8Array(GOAL_IMAGE_MAX_BYTES + 1);
    big.set(PNG);
    expect(checkGoalImage(big)).toEqual({ ok: false, reason: 'too_large' });
  });

  it('vide : empty', () => {
    expect(checkGoalImage(new Uint8Array(0))).toEqual({ ok: false, reason: 'empty' });
    expect(checkGoalImage(PNG, 0)).toEqual({ ok: false, reason: 'empty' });
  });

  it('signature inconnue : unsupported', () => {
    expect(checkGoalImage(bytes(...ascii('<svg></svg>')))).toEqual({
      ok: false,
      reason: 'unsupported',
    });
  });

  it('chaque format valide passe', () => {
    expect(checkGoalImage(JPEG)).toEqual({ ok: true, format: 'jpeg' });
    expect(checkGoalImage(WEBP)).toEqual({ ok: true, format: 'webp' });
    expect(checkGoalImage(GIF89)).toEqual({ ok: true, format: 'gif' });
  });
});

describe('CA6 · canModifyGoal', () => {
  it('actif modifiable, archivé non', () => {
    expect(canModifyGoal('active')).toBe(true);
    expect(canModifyGoal('archived')).toBe(false);
  });
});

describe('CA3 · progression', () => {
  it('entier 0-100 seulement (jamais corrigée)', () => {
    for (const ok of [0, 1, 50, 100]) expect(isValidProgress(ok)).toBe(true);
    for (const ko of [-1, 101, 1.5, Number.NaN, Infinity]) expect(isValidProgress(ko)).toBe(false);
  });
});

describe('groupGoalsByDomain', () => {
  const domains = [
    { id: 'd2', position: 1 },
    { id: 'd1', position: 0 },
    { id: 'd3', position: 2 },
  ];
  const goal = (id: string, domainId: string, createdAt: string) => ({ id, domainId, createdAt });

  it('groupe selon l’ordre des domaines et exclut les domaines sans objectif', () => {
    const { groups, orphans } = groupGoalsByDomain(
      [goal('a', 'd2', '2026-01-01'), goal('b', 'd1', '2026-01-02')],
      domains,
    );
    expect(groups.map((g) => g.domain.id)).toEqual(['d1', 'd2']);
    expect(orphans).toEqual([]);
  });

  it('trie les objectifs d’un groupe par création croissante, stable à égalité', () => {
    const { groups } = groupGoalsByDomain(
      [
        goal('late', 'd1', '2026-03-01'),
        goal('x', 'd1', '2026-02-01'),
        goal('y', 'd1', '2026-02-01'),
        goal('early', 'd1', '2026-01-01'),
      ],
      domains,
    );
    expect(groups[0]?.goals.map((g) => g.id)).toEqual(['early', 'x', 'y', 'late']);
  });

  it('renvoie les objectifs au domaine inconnu en orphelins', () => {
    const { groups, orphans } = groupGoalsByDomain(
      [goal('o2', 'zz', '2026-02-01'), goal('o1', 'zz', '2026-01-01')],
      domains,
    );
    expect(groups).toEqual([]);
    expect(orphans.map((g) => g.id)).toEqual(['o1', 'o2']);
  });

  it('gère les listes vides', () => {
    expect(groupGoalsByDomain([], domains)).toEqual({ groups: [], orphans: [] });
    expect(groupGoalsByDomain([goal('a', 'd1', '2026-01-01')], [])).toEqual({
      groups: [],
      orphans: [goal('a', 'd1', '2026-01-01')],
    });
  });

  it('ne mute pas ses entrées', () => {
    const gs = [goal('b', 'd2', '2026-02-01'), goal('a', 'd1', '2026-01-01')];
    const ds = [...domains];
    groupGoalsByDomain(gs, ds);
    expect(gs.map((g) => g.id)).toEqual(['b', 'a']);
    expect(ds.map((d) => d.id)).toEqual(['d2', 'd1', 'd3']);
  });
});
