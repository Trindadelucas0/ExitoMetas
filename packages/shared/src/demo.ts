import type { DashboardSnapshot } from './types.js';

export const emptySnapshot: DashboardSnapshot = {
  source: 'EMPTY',
  methodology: 'ON_TIME_RATE_V1',
  season: 'Aguardando primeira publicação',
  referenceLabel: 'Nenhuma planilha publicada',
  updatedAt: new Date(0).toISOString(),
  periodStart: null,
  periodEnd: null,
  totals: { tasks: 0, eligible: 0, completed: 0, open: 0, disregarded: 0, overdue: 0, dueToday: 0, dueNext7Days: 0, openOnTime: 0, completionRate: null, overdueRate: null, onTimeCompleted: 0, completedLate: 0, completedWithFine: 0, openOverdue: 0, onTimeRate: null, classifiedCount: 0, provisionalCount: 0, disqualifiedCount: 0 },
  ranking: [],
  departments: [],
};

