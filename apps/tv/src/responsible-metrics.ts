import type { RankingEntry } from '@exito/shared';

export interface ResponsibleMetric {
  label: string;
  value: string | number;
  tone: '' | 'positive' | 'negative';
}

export function responsibleMetrics(entry: RankingEntry): ResponsibleMetric[] {
  return [
    { label: 'No prazo', value: entry.onTimeCompletedTasks, tone: 'positive' },
    { label: 'Multas', value: entry.fineTasks, tone: entry.fineTasks ? 'negative' : 'positive' },
    { label: 'Concluídas em atraso', value: entry.completedLateTasks, tone: entry.completedLateTasks ? 'negative' : 'positive' },
    { label: 'Abertas fora do prazo', value: entry.openOverdueTasks, tone: entry.openOverdueTasks ? 'negative' : 'positive' },
    { label: 'Taxa', value: `${entry.onTimeRate?.toFixed(1) ?? 'N/D'}%`, tone: '' },
  ];
}
