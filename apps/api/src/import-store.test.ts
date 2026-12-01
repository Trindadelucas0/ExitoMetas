import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { RawTaskRow } from '@exito/shared';
import { ImportStore } from './import-store.js';

const directories: string[] = [];
afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

describe('ImportStore persistente', () => {
  it('restaura tarefas, hash e snapshot depois de reiniciar', () => {
    const directory = mkdtempSync(path.join(tmpdir(), 'exito-import-'));
    directories.push(directory);
    const storagePath = path.join(directory, 'state.json');
    const store = new ImportStore(storagePath);
    const staged = store.stage({
      companyId: 'company-1', fileName: 'mes.xlsx', buffer: Buffer.from('arquivo'),
      periodStart: '2026-11-01', periodEnd: '2026-11-30', referenceDate: '2026-11-26', rows: rows(),
    });
    store.publish(staged.id, 'company-1');

    const restored = new ImportStore(storagePath);
    expect(restored.getSnapshot('company-1')).toMatchObject({ source: 'IMPORT', periodStart: '2026-11-01', periodEnd: '2026-11-30' });
    expect(() => restored.stage({
      companyId: 'company-1', fileName: 'mes.xlsx', buffer: Buffer.from('arquivo'),
      periodStart: '2026-11-01', periodEnd: '2026-11-30', referenceDate: '2026-11-26', rows: rows(),
    })).toThrow('Este arquivo já foi publicado');
  });

  it('projeta os mesmos totais válidos que serão publicados', () => {
    const store = new ImportStore();
    const staged = store.stage({
      companyId: 'company-1', fileName: 'mes.xlsx', buffer: Buffer.from('projecao'),
      periodStart: '2026-11-01', periodEnd: '2026-11-30', referenceDate: '2026-11-26',
      rows: [
        ...rows(),
        occurrence(6, 'Concluídas', 'Não', 'Sim', 'Não'),
        occurrence(7, 'Concluídas', 'Não', 'Não', 'Sim'),
        occurrence(8, 'Abertas', 'Não', 'Não', 'Não'),
        occurrence(9, 'Desconsideradas', 'Não', 'Sim', 'Não'),
      ],
    });

    expect(staged.preview.rawPerformance).toMatchObject({ withFine: 2, completedLate: 1 });
    expect(staged.projectedTotals).toMatchObject({
      completed: 7,
      onTimeCompleted: 5,
      completedWithFine: 1,
      completedLate: 1,
      openOverdue: 1,
      disregarded: 1,
    });

    store.publish(staged.id, 'company-1');
    expect(store.getSnapshot('company-1').totals).toEqual(staged.projectedTotals);
  });
});

function rows(): RawTaskRow[] {
  return [1, 2, 3, 4, 5].map((rowNumber) => ({
    rowNumber, responsible: 'Ana', department: 'Fiscal', clientCode: String(rowNumber), clientName: 'Cliente',
    clientCnpj: `0012345600019${rowNumber}`, status: 'Concluídas', taskName: `Tarefa ${rowNumber}`, dueDate: '2026-11-10',
    onTime: 'Sim', completedWithFine: 'Não', completedLate: 'Não',
  }));
}

function occurrence(rowNumber: number, status: string, onTime: string, completedWithFine: string, completedLate: string): RawTaskRow {
  return {
    rowNumber, responsible: 'Ana', department: 'Fiscal', clientCode: String(rowNumber), clientName: 'Cliente',
    clientCnpj: `0012345600019${rowNumber}`, status, taskName: `Ocorrência ${rowNumber}`, dueDate: '2026-11-10',
    onTime, completedWithFine, completedLate,
  };
}
