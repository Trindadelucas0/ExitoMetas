import { rankEntries } from './scoring.js';
import { productivityByPerson, type PointRules } from './productivity.js';
import type { DashboardSnapshot, NormalizedTaskRow, RankingEntry } from './types.js';

interface Counters {
  tasks: number;
  completed: number;
  open: number;
  disregarded: number;
  onTimeCompleted: number;
  completedWithFine: number;
  completedLate: number;
  openOverdue: number;
}

const blankCounters = (): Counters => ({
  tasks: 0,
  completed: 0,
  open: 0,
  disregarded: 0,
  onTimeCompleted: 0,
  completedWithFine: 0,
  completedLate: 0,
  openOverdue: 0,
});

function dateOnly(value: string): string | null {
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const br = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (br) return `${br[3]}-${br[2]!.padStart(2, '0')}-${br[1]!.padStart(2, '0')}`;
  return null;
}

function apply(counter: Counters, row: NormalizedTaskRow): void {
  counter.tasks++;
  if (row.normalizedStatus === 'DISREGARDED') {
    counter.disregarded++;
    return;
  }
  if (row.normalizedStatus === 'COMPLETED') {
    counter.completed++;
    if (row.normalizedOnTime) counter.onTimeCompleted++;
    if (row.normalizedCompletedWithFine) counter.completedWithFine++;
    if (row.normalizedCompletedLate) counter.completedLate++;
  }
  if (row.normalizedStatus === 'OPEN') {
    counter.open++;
    if (row.normalizedOnTime === false) counter.openOverdue++;
  }
}

function percent(numerator: number, denominator: number): number | null {
  return denominator === 0 ? null : Number(((numerator / denominator) * 100).toFixed(2));
}

function titleCase(value: string): string {
  return value.toLocaleLowerCase('pt-BR').replace(/(^|\s)\p{L}/gu, (letter) => letter.toLocaleUpperCase('pt-BR'));
}

function disqualificationReasons(value: Counters): string[] {
  const reasons: string[] = [];
  if (value.completedWithFine > 0) reasons.push('MULTA');
  if (value.completedLate > 0) reasons.push('CONCLUSAO_ATRASADA');
  if (value.openOverdue > 0) reasons.push('TAREFA_ABERTA_FORA_PRAZO');
  return reasons;
}

export function buildDashboardSnapshot(input: {
  rows: NormalizedTaskRow[];
  periodStart: string;
  periodEnd: string;
  referenceDate?: string;
  previous?: DashboardSnapshot;
  productivity?: { rules: PointRules; completedAt: ReadonlyMap<string, string> };
  keepWeightedRanking?: boolean;
}): DashboardSnapshot {
  if (input.periodStart > input.periodEnd) throw new Error('A data inicial não pode ser posterior à data final.');
  const rows = input.rows.filter((row) => {
    const dueDate = dateOnly(row.dueDate);
    return dueDate !== null && dueDate >= input.periodStart && dueDate <= input.periodEnd;
  });
  const totals = blankCounters();
  const departments = new Map<string, Counters & { responsibles: Set<string> }>();
  const responsibles = new Map<string, Counters & { displayName: string; department: string }>();
  let dueToday = 0;
  let dueNext7Days = 0;
  const referenceDate = input.referenceDate ?? input.periodEnd;
  const nextWeek = new Date(`${referenceDate}T12:00:00Z`);
  nextWeek.setUTCDate(nextWeek.getUTCDate() + 7);
  const nextWeekDate = nextWeek.toISOString().slice(0, 10);

  for (const row of rows) {
    apply(totals, row);
    const department = departments.get(row.normalizedDepartment) ?? { ...blankCounters(), responsibles: new Set<string>() };
    apply(department, row);
    department.responsibles.add(row.normalizedResponsible);
    departments.set(row.normalizedDepartment, department);

    const responsible = responsibles.get(row.normalizedResponsible) ?? {
      ...blankCounters(),
      displayName: row.responsible.trim(),
      department: titleCase(row.normalizedDepartment),
    };
    apply(responsible, row);
    responsibles.set(row.normalizedResponsible, responsible);

    if (row.normalizedStatus === 'OPEN') {
      const dueDate = dateOnly(row.dueDate);
      if (dueDate === referenceDate) dueToday++;
      if (dueDate && dueDate > referenceDate && dueDate <= nextWeekDate) dueNext7Days++;
    }
  }

  const methodology = !input.productivity ? 'ON_TIME_RATE_V1'
    : input.keepWeightedRanking ? 'WEIGHTED_PRODUCTIVITY_V1' : 'INDIVIDUAL_ON_TIME_V1';
  const weightedRanking = methodology === 'WEIGHTED_PRODUCTIVITY_V1';
  const individualRanking = methodology === 'INDIVIDUAL_ON_TIME_V1';
  const points = input.productivity && productivityByPerson(rows, input.productivity.rules, input.productivity.completedAt);
  const previousPositions = new Map(input.previous?.methodology === methodology ? input.previous?.ranking.map((entry) => [entry.employeeId, entry.currentPosition]) : []);
  const ranking = rankEntries([...responsibles.entries()].map(([key, value]) => {
    const result = points?.get(key);
    const reasons = weightedRanking ? [] : disqualificationReasons(value);
    const minimumCompleted = individualRanking ? 1 : 5;
    const rankingEligibility = reasons.length > 0 ? 'DISQUALIFIED'
      : (weightedRanking ? !result : value.completed < minimumCompleted) ? 'PROVISIONAL' : 'ELIGIBLE';
    const onTimeRate = percent(value.onTimeCompleted, value.completed);
    const score = rankingEligibility !== 'ELIGIBLE' ? null : weightedRanking ? result?.netPoints ?? null : onTimeRate;
    return {
      employeeId: key,
      displayName: value.displayName,
      department: value.department,
      score,
      ...(individualRanking ? { officialPoints: rankingEligibility === 'DISQUALIFIED' ? 0 : score === null ? null : Number((score * 10).toFixed(2)) } : {}),
      ...(result && input.productivity ? { ...result, ruleVersion: input.productivity.rules.version } : {}),
      xp: 0,
      goalProgress: null,
      completionRate: percent(value.completed, value.completed + value.open),
      completedTasks: value.completed,
      eligibleTasks: value.completed + value.open,
      openTasks: value.open,
      overdueTasks: value.openOverdue,
      disregardedTasks: value.disregarded,
      onTimeRate,
      onTimeCompletedTasks: value.onTimeCompleted,
      fineTasks: value.completedWithFine,
      completedLateTasks: value.completedLate,
      openOverdueTasks: value.openOverdue,
      rankingEligibility,
      disqualificationReasons: reasons,
      methodology,
      previousPosition: previousPositions.get(key) ?? null,
      publicDisplay: 'FULL' as const,
    } satisfies Omit<RankingEntry, 'currentPosition' | 'movement' | 'movementDelta'>;
  }));

  const departmentRows = [...departments.entries()].map(([name, value]) => {
    const onTimeRate = percent(value.onTimeCompleted, value.completed);
    return {
      name: titleCase(name), score: onTimeRate, completionRate: percent(value.completed, value.completed + value.open), position: 0,
      tasks: value.tasks, completed: value.completed, open: value.open, overdue: value.openOverdue, disregarded: value.disregarded,
      responsibleCount: value.responsibles.size, onTimeCompleted: value.onTimeCompleted, completedLate: value.completedLate,
      completedWithFine: value.completedWithFine, openOverdue: value.openOverdue, onTimeRate,
    };
  }).sort((a, b) => (b.onTimeRate ?? -1) - (a.onTimeRate ?? -1))
    .map((entry, index) => ({ ...entry, position: index + 1 }));

  const eligible = totals.completed + totals.open;
  const classifiedCount = ranking.filter((entry) => entry.rankingEligibility === 'ELIGIBLE').length;
  const provisionalCount = ranking.filter((entry) => entry.rankingEligibility === 'PROVISIONAL').length;
  const disqualifiedCount = ranking.filter((entry) => entry.rankingEligibility === 'DISQUALIFIED').length;
  const formatDate = (value: string) => value.split('-').reverse().join('/');
  return {
    source: 'IMPORT', methodology, season: `Período ${formatDate(input.periodStart)} a ${formatDate(input.periodEnd)}`,
    ...(input.productivity ? { dataThrough: referenceDate, ruleVersion: input.productivity.rules.version } : {}),
    referenceLabel: `Dados com vencimento de ${formatDate(input.periodStart)} a ${formatDate(input.periodEnd)}`,
    updatedAt: new Date().toISOString(),
    periodStart: input.periodStart,
    periodEnd: input.periodEnd,
    totals: {
      tasks: totals.tasks, eligible, completed: totals.completed, open: totals.open, disregarded: totals.disregarded,
      overdue: totals.openOverdue, dueToday, dueNext7Days, openOnTime: Math.max(0, totals.open - totals.openOverdue),
      completionRate: percent(totals.completed, eligible), overdueRate: percent(totals.openOverdue, totals.open),
      onTimeCompleted: totals.onTimeCompleted, completedLate: totals.completedLate,
      completedWithFine: totals.completedWithFine, openOverdue: totals.openOverdue,
      onTimeRate: percent(totals.onTimeCompleted, totals.completed), classifiedCount, provisionalCount, disqualifiedCount,
    },
    ranking,
    departments: departmentRows,
  };
}
