import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { REQUIRED_HEADERS } from '@exito/shared';
import { parseTaskWorkbook } from './excel-parser.js';

describe('parseTaskWorkbook', () => {
  it('localiza o cabeçalho na linha 4 e preserva identificadores como texto', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Tarefas');
    sheet.addRow(['Filtros do relatório']);
    sheet.addRow([]);
    sheet.addRow([]);
    sheet.addRow([...REQUIRED_HEADERS]);
    sheet.addRow([]);
    sheet.addRow(['Ana', 'Fiscal', '001', 'Cliente', '00123456000199', 'Abertas', 'Tarefa', new Date('2026-11-30T00:00:00Z'), 'Sim', 'Não', 'Não']);
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    const parsed = await parseTaskWorkbook(buffer);
    expect(parsed.rows[0]?.clientCode).toBe('001');
    expect(parsed.rows[0]?.clientCnpj).toBe('00123456000199');
    expect(parsed.rows[0]?.dueDate).toBe('2026-11-30');
    expect(parsed.headerRow).toBe(4);
    expect(parsed.rows[0]?.onTime).toBe('Sim');
  });

  it('converte número serial do Excel na coluna de vencimento', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Tarefas');
    sheet.addRow([...REQUIRED_HEADERS]);
    sheet.addRow(['Ana', 'Fiscal', '001', 'Cliente', '00123456000199', 'Abertas', 'Tarefa', 46329, 'Sim', 'Não', 'Não']);
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    const parsed = await parseTaskWorkbook(buffer);
    expect(parsed.rows[0]?.dueDate).toBe('2026-11-03');
  });

  it('recusa publicação sem as três colunas de desempenho', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Tarefas');
    sheet.addRow([...REQUIRED_HEADERS.slice(0, 8)]);
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    await expect(parseTaskWorkbook(buffer)).rejects.toThrow('Colunas obrigatórias ausentes');
  });
});

