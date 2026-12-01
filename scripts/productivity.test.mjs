import { strict as assert } from 'node:assert';
import { Buffer } from 'node:buffer';
import { test } from 'node:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initialPointRules } from '../packages/shared/dist/index.js';
import { ImportStore } from '../apps/api/dist/import-store.js';

const companyId = 'company-a';
const penalties = { fine: 15, late: 30, openOverdue: 600 };
const task = (clientCode, overrides = {}) => ({
  rowNumber: Number(clientCode), clientCode, clientName: 'Cliente', clientCnpj: '00123456000199',
  responsible: 'Pessoa', department: 'Fiscal', taskName: 'Emissão de nota fiscal',
  dueDate: '2026-11-10', status: 'Concluídas', onTime: 'Sim',
  completedWithFine: 'Não', completedLate: 'Não', ...overrides,
});

function stage(store, referenceDate, rows, mode = 'normal', variant = '') {
  return store.stage({
    companyId, referenceDate, mode, rows, periodStart: '2026-11-01', periodEnd: '2026-11-30',
    fileName: 'tarefas.xlsx', buffer: Buffer.from(referenceDate + variant),
  });
}

test('aplica pesos, faixas, tipo novo e descontos à mesma prévia e publicação', () => {
  const store = new ImportStore();
  const seed = initialPointRules();
  assert.equal(seed.types.length, 25);
  assert.equal(seed.types.reduce((sum, type) => sum + type.weight, 0), 100);
  const rows = [
    task('1', { dueDate: '2026-11-11' }), task('2'),
    task('3', { taskName: 'Desconhecida', status: 'Abertas', onTime: 'Não' }),
    task('4', { taskName: 'Ignorada', status: 'Desconsideradas', onTime: 'Não', completedWithFine: 'Sim' }),
    task('5', { dueDate: '2026-11-09', onTime: 'Não', completedLate: 'Sim' }),
    task('6', { dueDate: '2026-11-08', onTime: 'Não', completedWithFine: 'Sim' }),
  ];
  assert.equal(stage(store, '2026-11-10', rows).preview.canPublish, false);
  store.saveRules(companyId, 0, penalties, []);
  const preview = stage(store, '2026-11-10', rows);
  assert.equal(preview.preview.canPublish, true);
  assert.deepEqual(preview.weighted.newTypes, ['Desconhecida']);
  store.publish(preview.id, companyId);
  const [entry] = store.getSnapshot(companyId).ranking;
  assert.deepEqual(entry, preview.weighted.snapshot.ranking[0]);
  assert.equal(entry.earnedPoints, 300);
  assert.equal(entry.penaltyPoints, 645);
  assert.equal(entry.netPoints, -345);
  assert.equal(entry.productivityRate, -34.5);
  assert.equal(entry.currentPosition, null);
  assert.equal(entry.officialPoints, 0);
  assert.deepEqual(entry.disqualificationReasons, ['MULTA', 'CONCLUSAO_ATRASADA', 'TAREFA_ABERTA_FORA_PRAZO']);
  assert.equal(store.getRules(companyId).types.at(-1).weight, 1);
  assert.equal(store.getRules('company-b').types.length, 25);
});

test('reprocessa cortes fora de ordem, deduplica, persiste e detecta prévia vencida', () => {
  const directory = mkdtempSync(join(tmpdir(), 'metas-productivity-'));
  try {
    const file = join(directory, 'state.json');
    const store = new ImportStore(file);
    store.saveRules(companyId, 0, penalties, []);
    const tasks = [task('1'), task('2', { responsible: 'Outra' })];
    const late = stage(store, '2026-11-11', tasks, 'reprocess');
    const stale = stage(store, '2026-11-12', tasks);
    store.publish(late.id, companyId);
    assert.throws(() => store.publish(stale.id, companyId), /desde a prévia/);
    assert.throws(() => stage(store, '2026-11-09', tasks), /Reprocessar/);
    const early = stage(store, '2026-11-09', tasks, 'reprocess');
    store.publish(early.id, companyId);
    const restored = new ImportStore(file);
    assert.equal(restored.getLastCutoff(companyId), '2026-11-11');
    assert.deepEqual(restored.getSnapshot(companyId).ranking.map((entry) => [entry.netPoints, entry.currentPosition]), [[1000, 1], [1000, 1]]);
    const duplicate = stage(restored, '2026-11-09', tasks);
    restored.publish(duplicate.id, companyId);
    assert.equal(restored.getPersistedPointState(companyId).batches.length, 2);
    const replacement = stage(restored, '2026-11-09', [], 'reprocess', 'replacement');
    restored.publish(replacement.id, companyId);
    assert.equal(restored.getSnapshot(companyId).ranking[0].netPoints, 0);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('usa o primeiro corte de conclusão após transferência e fixa a regra por competência', () => {
  const store = new ImportStore();
  const zero = { fine: 0, late: 0, openOverdue: 0 };
  store.saveRules(companyId, 0, zero, []);
  const first = stage(store, '2026-11-09', [task('1', { status: 'Abertas' })]);
  store.publish(first.id, companyId);
  const completed = stage(store, '2026-11-10', [task('1', { responsible: 'Nova pessoa' })]);
  store.publish(completed.id, companyId);
  store.saveRules(companyId, 1, zero, [{ code: 'T003', weight: 2, active: false }]);
  const later = stage(store, '2026-11-13', [task('1', { responsible: 'Nova pessoa' })]);
  store.publish(later.id, companyId);
  const entry = store.getSnapshot(companyId).ranking[0];
  assert.equal(entry.displayName, 'Nova pessoa');
  assert.equal(entry.netPoints, 800);
  assert.equal(entry.ruleVersion, 1);
  const recalculate = stage(store, '2026-11-13', [task('1', { responsible: 'Nova pessoa' })], 'reprocess');
  store.publish(recalculate.id, companyId);
  assert.equal(store.getSnapshot(companyId).ruleVersion, 2);
  assert.equal(store.getSnapshot(companyId).ranking[0].currentPosition, 1);
  assert.equal(store.getSnapshot(companyId).ranking[0].officialPoints, 1000);
  assert.equal(store.getSnapshot(companyId).ranking[0].productivityRate, undefined);
});

test('classifica por pontualidade individual e reprocessa a mesma importação legada', () => {
  const store = new ImportStore();
  const zero = { fine: 0, late: 0, openOverdue: 0 };
  store.saveRules(companyId, 0, zero, []);
  const rows = [
    ...Array.from({ length: 8 }, (_, i) => task(String(i + 1), { responsible: 'Oito' })),
    task('9', { responsible: 'Oito', status: 'Abertas' }),
    task('10', { responsible: 'Um' }),
    task('11', { responsible: 'Multa', onTime: 'Não', completedWithFine: 'Sim' }),
    task('12', { responsible: 'Atraso', onTime: 'Não', completedLate: 'Sim' }),
    task('13', { responsible: 'Vencida', status: 'Abertas', onTime: 'Não' }),
    task('14', { responsible: 'Pendente', status: 'Abertas' }),
    task('15', { responsible: 'Um', status: 'Desconsideradas', onTime: 'Não', completedWithFine: 'Sim' }),
  ];
  const original = stage(store, '2026-11-09', rows);
  store.publish(original.id, companyId);
  const state = store.getPersistedPointState(companyId);
  const batch = state.batches[0];
  const key = '2026-11-01:2026-11-30';
  state.periods[key] = store.snapshotFor(state.batches, batch, state.versions[key], undefined, true);
  assert.equal(stage(store, '2026-11-09', rows).weighted.snapshot.methodology, 'WEIGHTED_PRODUCTIVITY_V1');

  const replay = stage(store, '2026-11-09', rows, 'reprocess');
  store.publish(replay.id, companyId);
  const result = store.getSnapshot(companyId);
  assert.equal(result.methodology, 'INDIVIDUAL_ON_TIME_V1');
  assert.equal(store.getPersistedPointState(companyId).batches.length, 1);
  assert.deepEqual(result.ranking, replay.weighted.snapshot.ranking);
  const byName = new Map(result.ranking.map((entry) => [entry.displayName, entry]));
  assert.notEqual(byName.get('Oito').netPoints, byName.get('Um').netPoints);
  for (const name of ['Oito', 'Um']) {
    assert.equal(byName.get(name).officialPoints, 1000);
    assert.equal(byName.get(name).currentPosition, 1);
  }
  for (const [name, reason] of [['Multa', 'MULTA'], ['Atraso', 'CONCLUSAO_ATRASADA'], ['Vencida', 'TAREFA_ABERTA_FORA_PRAZO']]) {
    const entry = byName.get(name);
    assert.equal(entry.officialPoints, 0);
    assert.equal(entry.currentPosition, null);
    assert.deepEqual(entry.disqualificationReasons, [reason]);
  }
  assert.equal(byName.get('Pendente').rankingEligibility, 'PROVISIONAL');
  assert.equal(byName.get('Pendente').officialPoints, null);
});
