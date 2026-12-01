import { describe, expect, it } from 'vitest';
import type { RankingEntry } from '@exito/shared';
import { responsibleMetrics } from './responsible-metrics';

describe('responsibleMetrics', () => {
  it('mantém conclusões atrasadas e abertas fora do prazo em indicadores separados', () => {
    const metrics = responsibleMetrics(entry({ completedLateTasks: 65, openOverdueTasks: 3 }));

    expect(metrics).toEqual(expect.arrayContaining([
      expect.objectContaining({ label: 'Concluídas em atraso', value: 65 }),
      expect.objectContaining({ label: 'Abertas fora do prazo', value: 3 }),
    ]));
    expect(metrics).not.toContainEqual(expect.objectContaining({ label: 'Atrasos', value: 68 }));
  });
});

function entry(overrides: Partial<RankingEntry>): RankingEntry {
  return {
    employeeId: 'gabriel', displayName: 'Gabriel Henrique', department: 'Fiscal', score: null, xp: 0,
    goalProgress: null, completionRate: 96.65, completedTasks: 202, eligibleTasks: 209, openTasks: 7,
    overdueTasks: 3, disregardedTasks: 38, onTimeRate: 17.33, onTimeCompletedTasks: 35, fineTasks: 102,
    completedLateTasks: 65, openOverdueTasks: 3, rankingEligibility: 'DISQUALIFIED',
    disqualificationReasons: ['MULTA', 'CONCLUSAO_ATRASADA', 'TAREFA_ABERTA_FORA_PRAZO'],
    methodology: 'ON_TIME_RATE_V1', currentPosition: null, previousPosition: null, movement: 'NEW',
    movementDelta: null, publicDisplay: 'FULL', ...overrides,
  };
}
