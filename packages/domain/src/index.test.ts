import { describe, expect, it } from 'vitest';
import * as domain from './index.js';

describe('surface publique de @numee/domain', () => {
  it('réexporte les réglages, le domaine de charge et de l’année, sans fuite de dates.ts', () => {
    expect(Object.keys(domain).sort()).toEqual(
      [
        // settings
        'DEFAULT_USER_SETTINGS',
        'LOAD_ITEM_TYPES',
        // load
        'AMBER_FROM_PERCENT',
        'DEFAULT_WORKING_WEEKDAYS',
        'EXTERNAL_EVENT_SLOT_MINUTES',
        'LOAD_LEVELS',
        'LoadInputError',
        'RED_ABOVE_PERCENT',
        'compareFill',
        'computeWeekCapacity',
        'computeWeekLoad',
        'crossedIntoRed',
        'defaultPointsFor',
        'externalEventPoints',
        'fillRatio',
        'findRedChainAlerts',
        'groupGoalsByDomain',
        'itemPoints',
        'levelFor',
        'moveId',
        'moveToIndex',
        'planDomainDeletion',
        'proposeMove',
        // year
        'DEFAULT_LIFE_DOMAINS',
        'GOAL_STATUSES',
        'PROGRESS_MAX',
        'PROGRESS_MIN',
        'YEAR_MAX',
        'YEAR_MIN',
        'isGoalStatus',
        'isValidGoalYear',
        'isValidProgress',
        // goals
        'GOAL_IMAGE_FORMATS',
        'GOAL_IMAGE_MAX_BYTES',
        'GOAL_IMAGE_META',
        'canModifyGoal',
        'checkGoalImage',
        'detectImageFormat',
      ].sort(),
    );
  });

  it('expose des fonctions utilisables depuis l’entrée du paquet', () => {
    expect(
      domain.levelFor(
        70,
        domain.computeWeekCapacity({
          weekDays: ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18'],
          daysOff: [],
          threshold: 100,
        }),
      ),
    ).toBe('amber');
  });
});
