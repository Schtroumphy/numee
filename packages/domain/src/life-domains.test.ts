import { describe, expect, it } from 'vitest';
import { moveId, moveToIndex, planDomainDeletion } from './life-domains.js';

const ids = ['a', 'b', 'c'];

describe('planDomainDeletion', () => {
  it('supprime directement sans objectif, même seul ou avec une cible', () => {
    expect(planDomainDeletion({ domainId: 'a', domainIds: ['a'], goalCount: 0 })).toEqual({
      action: 'delete',
    });
    expect(
      planDomainDeletion({ domainId: 'a', domainIds: ids, goalCount: 0, moveToId: 'b' }),
    ).toEqual({ action: 'delete' });
  });

  it('refuse le dernier domaine avec objectifs', () => {
    expect(planDomainDeletion({ domainId: 'a', domainIds: ['a'], goalCount: 2 })).toEqual({
      action: 'refuse',
      reason: 'last_domain',
    });
  });

  it('exige une destination', () => {
    const base = { domainId: 'a', domainIds: ids, goalCount: 1 };
    const refused = { action: 'refuse', reason: 'needs_target' };
    expect(planDomainDeletion(base)).toEqual(refused);
    expect(planDomainDeletion({ ...base, moveToId: null })).toEqual(refused);
  });

  it('refuse une destination égale au domaine ou inconnue', () => {
    const base = { domainId: 'a', domainIds: ids, goalCount: 1 };
    const refused = { action: 'refuse', reason: 'invalid_target' };
    expect(planDomainDeletion({ ...base, moveToId: 'a' })).toEqual(refused);
    expect(planDomainDeletion({ ...base, moveToId: 'z' })).toEqual(refused);
  });

  it('déplace puis supprime avec une destination valide', () => {
    expect(
      planDomainDeletion({ domainId: 'a', domainIds: ids, goalCount: 3, moveToId: 'c' }),
    ).toEqual({ action: 'move_then_delete', targetId: 'c' });
  });
});

describe('moveId', () => {
  it("monte et descend d'un cran", () => {
    expect(moveId(ids, 'b', 'up')).toEqual(['b', 'a', 'c']);
    expect(moveId(ids, 'b', 'down')).toEqual(['a', 'c', 'b']);
  });

  it("ne bouge pas aux bornes ni pour un id absent, sans modifier l'entrée", () => {
    expect(moveId(ids, 'a', 'up')).toEqual(ids);
    expect(moveId(ids, 'c', 'down')).toEqual(ids);
    expect(moveId(ids, 'z', 'up')).toEqual(ids);
    expect(moveId(ids, 'z', 'up')).not.toBe(ids);
    expect(ids).toEqual(['a', 'b', 'c']);
  });
});

describe('moveToIndex', () => {
  it("déplace vers l'index cible", () => {
    expect(moveToIndex(ids, 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveToIndex(ids, 2, 0)).toEqual(['c', 'a', 'b']);
  });

  it('bride les bornes et ignore les index identiques ou invalides', () => {
    expect(moveToIndex(ids, 0, 99)).toEqual(['b', 'c', 'a']);
    expect(moveToIndex(ids, 2, -5)).toEqual(['c', 'a', 'b']);
    expect(moveToIndex(ids, 1, 1)).toEqual(ids);
    expect(moveToIndex(ids, 9, 0)).toEqual(ids);
    expect(moveToIndex(ids, -1, 0)).toEqual(ids);
  });
});
