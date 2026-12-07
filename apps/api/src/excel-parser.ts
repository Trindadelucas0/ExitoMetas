import ExcelJS from 'exceljs';
import { REQUIRED_HEADERS, type RawTaskRow } from '@exito/shared';

const headerAliases = new Map(REQUIRED_HEADERS.map((header) => [normalizeHeader(header), header]));

const DUE_DATE_HEADER = 'Tarefa - Data de Vencimento (completa)';

// Excel conta dias a partir de 30/12/1899 (serial 1 = 01/01/1900) e inclui
// incorretamente o dia 29/02/1900, que não existiu.
const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30);
const MS_PER_DAY = 86_400_000;
const EXCEL_MAX_SERIAL = 2_958_465; // 31/12/9999

function excelSerialToIso(value: number): string | null {
  const serial = Math.trunc(value);
  if (!Number.isFinite(serial) || serial < 1 || serial > EXCEL_MAX_SERIAL) return null;
  const date = new Date(EXCEL_EPOCH_MS + (serial + 1) * MS_PER_DAY);
  if (serial > 60) date.setUTCDate(date.getUTCDate() - 1); // corrige o dia 29/02/1900 inexistente
  if (!Number.isFinite(date.getTime())) return null;
  const iso = date.toISOString().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : null;
}

function normalizeHeader(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
}

function cellText(cell: ExcelJS.Cell, header?: string): string {
  if (cell.value instanceof Date) return cell.value.toISOString().slice(0, 10);
  if (typeof cell.value === 'number' && header === DUE_DATE_HEADER) {
    const serial = excelSerialToIso(cell.value);
    if (serial) return serial;
  }
  if (typeof cell.value === 'string' && header === DUE_DATE_HEADER) {
    const serial = Number(cell.value.trim());
    if (!Number.isNaN(serial)) {
      const converted = excelSerialToIso(serial);
      if (converted) return converted;
    }
  }
  if (typeof cell.value === 'object' && cell.value && 'text' in cell.value) return String(cell.value.text).trim();
  return cell.text.trim();
}

export interface ParsedWorkbook {
  sheetName: string;
  headerRow: number;
  headers: string[];
  rows: RawTaskRow[];
}

export async function parseTaskWorkbook(buffer: Buffer): Promise<ParsedWorkbook> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  const worksheet = workbook.worksheets[0];
  if (!worksheet) throw new Error('A planilha não possui uma aba legível.');
  let headerRow = 0;
  const scanLimit = Math.min(100, worksheet.rowCount);
  for (let rowNumber = 1; rowNumber <= scanLimit; rowNumber++) {
    const candidates = (worksheet.getRow(rowNumber).values as Array<string | undefined>).map((value) => normalizeHeader(String(value ?? '')));
    if (candidates.includes(normalizeHeader(REQUIRED_HEADERS[0])) && candidates.includes(normalizeHeader(REQUIRED_HEADERS[5]))) {
      headerRow = rowNumber;
      break;
    }
  }
  if (!headerRow) {
    // Fallback: procura o cabeçalho em toda a planilha, não só nas primeiras linhas.
    for (let rowNumber = scanLimit + 1; rowNumber <= worksheet.rowCount; rowNumber++) {
      const candidates = (worksheet.getRow(rowNumber).values as Array<string | undefined>).map((value) => normalizeHeader(String(value ?? '')));
      if (candidates.includes(normalizeHeader(REQUIRED_HEADERS[0])) && candidates.includes(normalizeHeader(REQUIRED_HEADERS[5]))) {
        headerRow = rowNumber;
        break;
      }
    }
  }
  if (!headerRow) throw new Error(`Não foi possível localizar o cabeçalho da planilha (procurou nas primeiras ${scanLimit} linhas e em todo o arquivo). Verifique se as colunas obrigatórias existem e têm os nomes corretos.`);
  const sourceHeaders = worksheet.getRow(headerRow).values as Array<string | undefined>;
  const indexes = new Map<string, number>();
  for (let index = 1; index < sourceHeaders.length; index++) {
    const raw = String(sourceHeaders[index] ?? '').trim();
    const canonical = headerAliases.get(normalizeHeader(raw));
    if (canonical) indexes.set(canonical, index);
  }
  const missing = REQUIRED_HEADERS.filter((header) => !indexes.has(header));
  if (missing.length > 0) throw new Error(`Colunas obrigatórias ausentes: ${missing.join(', ')}`);

  const read = (row: ExcelJS.Row, header: (typeof REQUIRED_HEADERS)[number]) => cellText(row.getCell(indexes.get(header)!), header);
  const rows: RawTaskRow[] = [];
  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber <= headerRow) return;
    const values = REQUIRED_HEADERS.map((header) => read(row, header));
    if (values.every((value) => !value)) return;
    if (values.some((value) => !value)) throw new Error(`Linha ${rowNumber} possui campo obrigatório vazio.`);
    rows.push({
      rowNumber,
      responsible: read(row, 'Tarefa - Responsável'),
      department: read(row, 'Empresa - Departamento'),
      clientCode: read(row, 'Cliente - Código'),
      clientName: read(row, 'Cliente - Nome'),
      clientCnpj: read(row, 'Cliente - CNPJ'),
      status: read(row, 'Tarefa - Status'),
      taskName: read(row, 'Tarefa - Nome'),
      dueDate: read(row, 'Tarefa - Data de Vencimento (completa)'),
      onTime: read(row, 'Tarefa - No prazo?'),
      completedWithFine: read(row, 'Tarefa - Concluída com Multa'),
      completedLate: read(row, 'Tarefa - Concluída em Atraso'),
    });
  });
  return { sheetName: worksheet.name, headerRow, headers: [...REQUIRED_HEADERS], rows };
}

