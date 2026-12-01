import { describe, expect, it } from 'vitest';
import { buildDashboardSnapshot, buildImportPreview, calculatePerformanceScore, normalizeStatus, normalizeTaskRow, normalizeText, rankEntries } from './index.js';
import type { RawTaskRow } from './types.js';

const row = (overrides: Partial<RawTaskRow> = {}): RawTaskRow => ({
  rowNumber: 2,
  responsible: 'PEDRO CARVALHO ESTAGIO',
  department: 'Juridico',
  clientCode: '001',
  clientName: 'Cliente teste',
  clientCnpj: '00123456000199',
  status: 'Abertas',
  taskName: 'Apuração mensal',
  dueDate: '2026-11-30',
  onTime: 'Sim',
  completedWithFine: 'Não',
  completedLate: 'Não',
  ...overrides,
});

describe('normalização', () => {
  it('normaliza acentos, caixa e espaços', () => expect(normalizeText('  Jurídico  ')).toBe('JURIDICO'));
  it('reconhece os três status da fonte', () => {
    expect(normalizeStatus('Abertas')).toBe('OPEN');
    expect(normalizeStatus('Concluídas')).toBe('COMPLETED');
    expect(normalizeStatus('Desconsideradas')).toBe('DISREGARDED');
  });
});

describe('importação incremental', () => {
  it('ignora duplicidade exata e preserva uma linha', () => {
    const preview = buildImportPreview([row(), row({ rowNumber: 3 })], { companyId: 'company-1' });
    expect(preview.totalRows).toBe(2);
    expect(preview.uniqueRows).toBe(1);
    expect(preview.exactDuplicateRows).toBe(1);
    expect(preview.rawPerformance.onTime).toBe(2);
    expect(preview.performance.onTime).toBe(1);
  });
  it('bloqueia status desconhecido', () => {
    const preview = buildImportPreview([row({ status: 'Em análise' })], { companyId: 'company-1' });
    expect(preview.canPublish).toBe(false);
    expect(preview.unknownStatusRows).toBe(1);
  });
  it('trata mudança de status como atualização, não tarefa nova', () => {
    const first = buildImportPreview([row()], { companyId: 'company-1' });
    const existing = new Map(first.rows.map((item) => [item.identityKey, item]));
    const next = buildImportPreview([row({ status: 'Concluídas' })], { companyId: 'company-1', existingTasks: existing });
    expect(next.newRows).toBe(0);
    expect(next.updatedRows).toBe(1);
  });
  it('bloqueia combinações incoerentes dos indicadores de desempenho', () => {
    const preview = buildImportPreview([row({ status: 'Concluídas', onTime: 'Sim', completedWithFine: 'Sim' })], { companyId: 'company-1' });
    expect(preview.canPublish).toBe(false);
    expect(preview.invalidPerformanceRows).toBe(1);
  });
});

describe('score e ranking', () => {
  it('redistribui qualidade ausente em 77,78/22,22', () => {
    const result = calculatePerformanceScore({ goalProgress: 90, completionRate: 80 });
    expect(result.score).toBe(87.78);
    expect(result.weights.goal).toBeCloseTo(0.777777, 5);
  });
  it('retorna N/D quando não há denominador elegível', () => {
    expect(calculatePerformanceScore({ goalProgress: 90, completionRate: null }).score).toBeNull();
  });
  it('calcula movimento comparando a posição anterior', () => {
    const ranked = rankEntries([
      rankingFixture({ employeeId: '1', displayName: 'A', score: 90, previousPosition: 2 }),
      rankingFixture({ employeeId: '2', displayName: 'B', score: 80, previousPosition: 1 }),
    ]);
    expect(ranked[0]?.movement).toBe('UP');
    expect(ranked[1]?.movement).toBe('DOWN');
  });
});

describe('snapshot operacional', () => {
  it('deriva KPIs, atrasos e responsáveis somente das linhas importadas', () => {
    const rows = [
      normalizeTaskRow(row({ responsible: 'Maria Operacional', status: 'Concluídas', dueDate: '20/11/2026' }), 'company-1'),
      normalizeTaskRow(row({ rowNumber: 3, responsible: 'Maria Operacional', taskName: 'Entrega 2', status: 'Abertas', dueDate: '25/11/2026', onTime: 'Não' }), 'company-1'),
      normalizeTaskRow(row({ rowNumber: 4, responsible: 'João Executor', taskName: 'Entrega 3', status: 'Abertas', dueDate: '26/11/2026' }), 'company-1'),
      normalizeTaskRow(row({ rowNumber: 5, responsible: 'João Executor', taskName: 'Entrega 4', status: 'Desconsideradas', dueDate: '30/11/2026' }), 'company-1'),
    ];
    const snapshot = buildDashboardSnapshot({ rows, periodStart: '2026-11-01', periodEnd: '2026-11-30', referenceDate: '2026-11-26' });
    expect(snapshot.source).toBe('IMPORT');
    expect(snapshot.totals).toMatchObject({ tasks: 4, eligible: 3, completed: 1, open: 2, overdue: 1, dueToday: 1, disregarded: 1 });
    expect(snapshot.ranking.map((entry) => entry.displayName).sort()).toEqual(['João Executor', 'Maria Operacional']);
  });

  it('classifica com cinco conclusões válidas e mantém quatro como provisório', () => {
    const rows = [1, 2, 3, 4, 5].map((number) => normalizeTaskRow(row({ rowNumber: number, responsible: 'Pessoa Elegível', taskName: `Entrega ${number}`, status: 'Concluídas' }), 'company-1'));
    rows.push(...[6, 7, 8, 9].map((number) => normalizeTaskRow(row({ rowNumber: number, responsible: 'Pessoa Provisória', taskName: `Entrega ${number}`, status: 'Concluídas' }), 'company-1')));
    const snapshot = buildDashboardSnapshot({ rows, periodStart: '2026-11-01', periodEnd: '2026-11-30' });
    expect(snapshot.ranking.find((entry) => entry.displayName === 'Pessoa Elegível')).toMatchObject({ rankingEligibility: 'ELIGIBLE', score: 100, currentPosition: 1 });
    expect(snapshot.ranking.find((entry) => entry.displayName === 'Pessoa Provisória')).toMatchObject({ rankingEligibility: 'PROVISIONAL', score: null, currentPosition: null });
  });

  it.each([
    ['multa', { status: 'Concluídas', onTime: 'Não', completedWithFine: 'Sim' }, 'MULTA'],
    ['conclusão atrasada', { status: 'Concluídas', onTime: 'Não', completedLate: 'Sim' }, 'CONCLUSAO_ATRASADA'],
    ['aberta vencida', { status: 'Abertas', onTime: 'Não' }, 'TAREFA_ABERTA_FORA_PRAZO'],
  ])('desclassifica por %s', (_label, penalty, reason) => {
    const rows = [1, 2, 3, 4, 5].map((number) => normalizeTaskRow(row({ rowNumber: number, taskName: `Entrega ${number}`, status: 'Concluídas' }), 'company-1'));
    rows.push(normalizeTaskRow(row({ rowNumber: 6, taskName: 'Ocorrência', ...penalty }), 'company-1'));
    const [entry] = buildDashboardSnapshot({ rows, periodStart: '2026-11-01', periodEnd: '2026-11-30' }).ranking;
    expect(entry).toMatchObject({ rankingEligibility: 'DISQUALIFIED', score: null, currentPosition: null });
    expect(entry?.disqualificationReasons).toContain(reason);
  });

  it('ignora ocorrências em tarefas desconsideradas', () => {
    const rows = [1, 2, 3, 4, 5].map((number) => normalizeTaskRow(row({ rowNumber: number, taskName: `Entrega ${number}`, status: 'Concluídas' }), 'company-1'));
    rows.push(normalizeTaskRow(row({ rowNumber: 6, taskName: 'Ignorada', status: 'Desconsideradas', onTime: 'Não', completedWithFine: 'Sim' }), 'company-1'));
    const [entry] = buildDashboardSnapshot({ rows, periodStart: '2026-11-01', periodEnd: '2026-11-30' }).ranking;
    expect(entry).toMatchObject({ rankingEligibility: 'ELIGIBLE', score: 100 });
  });

  it('compartilha posição em empate sem usar volume como desempate', () => {
    const rows = [1, 2, 3, 4, 5].map((number) => normalizeTaskRow(row({ rowNumber: number, responsible: 'A', taskName: `A ${number}`, status: 'Concluídas' }), 'company-1'));
    rows.push(...[6, 7, 8, 9, 10, 11].map((number) => normalizeTaskRow(row({ rowNumber: number, responsible: 'B', taskName: `B ${number}`, status: 'Concluídas' }), 'company-1')));
    const snapshot = buildDashboardSnapshot({ rows, periodStart: '2026-11-01', periodEnd: '2026-11-30' });
    expect(snapshot.ranking.map((entry) => entry.currentPosition)).toEqual([1, 1]);
  });

  it('considera somente vencimentos dentro do período inclusivo', () => {
    const rows = [
      normalizeTaskRow(row({ rowNumber: 1, taskName: 'Antes', dueDate: '2026-10-31', status: 'Concluídas' }), 'company-1'),
      normalizeTaskRow(row({ rowNumber: 2, taskName: 'Início', dueDate: '2026-11-01', status: 'Concluídas' }), 'company-1'),
      normalizeTaskRow(row({ rowNumber: 3, taskName: 'Fim', dueDate: '2026-11-26', status: 'Concluídas' }), 'company-1'),
      normalizeTaskRow(row({ rowNumber: 4, taskName: 'Depois', dueDate: '2026-11-27', status: 'Concluídas' }), 'company-1'),
    ];
    const snapshot = buildDashboardSnapshot({ rows, periodStart: '2026-11-01', periodEnd: '2026-11-26' });
    expect(snapshot.totals.tasks).toBe(2);
    expect(snapshot.periodStart).toBe('2026-11-01');
    expect(snapshot.periodEnd).toBe('2026-11-26');
  });
});

function rankingFixture(overrides: Record<string, unknown>) {
  return {
    employeeId: 'employee', displayName: 'Pessoa', department: 'Fiscal', score: 100, xp: 0, goalProgress: null,
    completionRate: 100, completedTasks: 5, eligibleTasks: 5, openTasks: 0, overdueTasks: 0, disregardedTasks: 0,
    onTimeRate: 100, onTimeCompletedTasks: 5, fineTasks: 0, completedLateTasks: 0, openOverdueTasks: 0,
    rankingEligibility: 'ELIGIBLE' as const, disqualificationReasons: [], methodology: 'ON_TIME_RATE_V1' as const,
    previousPosition: null, publicDisplay: 'FULL' as const, ...overrides,
  };
}
