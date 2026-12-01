import { normalizeTaskRow } from './normalization.js';
import type { ImportMode, ImportPreview, NormalizedTaskRow, RawTaskRow, TaskStatus } from './types.js';

interface PreviewOptions {
  companyId: string;
  mode?: ImportMode;
  knownResponsibleAliases?: Set<string>;
  knownDepartments?: Set<string>;
  existingTasks?: Map<string, NormalizedTaskRow>;
}

const emptyStatuses = (): Record<TaskStatus, number> => ({ OPEN: 0, COMPLETED: 0, DISREGARDED: 0, UNKNOWN: 0 });

export function buildImportPreview(rows: RawTaskRow[], options: PreviewOptions): ImportPreview {
  const mode = options.mode ?? 'INCREMENTAL';
  const normalized = rows.map((row) => normalizeTaskRow(row, options.companyId));
  const seenFingerprints = new Set<string>();
  const identityGroups = new Map<string, NormalizedTaskRow[]>();
  const uniqueRows: NormalizedTaskRow[] = [];
  const issues: ImportPreview['issues'] = [];
  const departments: Record<string, number> = {};
  const statuses = emptyStatuses();
  let exactDuplicateRows = 0;
  let unknownStatusRows = 0;
  let unmappedResponsibleRows = 0;
  let unmappedDepartmentRows = 0;
  let invalidPerformanceRows = 0;
  const rawPerformance = { onTime: 0, withFine: 0, completedLate: 0 };
  const performance = { onTime: 0, withFine: 0, completedLate: 0 };

  for (const row of normalized) {
    if (row.normalizedOnTime === true) rawPerformance.onTime++;
    if (row.normalizedCompletedWithFine === true) rawPerformance.withFine++;
    if (row.normalizedCompletedLate === true) rawPerformance.completedLate++;
    if (seenFingerprints.has(row.rowFingerprint)) {
      exactDuplicateRows++;
      issues.push({ rowNumber: row.rowNumber, code: 'EXACT_DUPLICATE', message: 'Linha repetida no mesmo arquivo; será ignorada.' });
      continue;
    }
    seenFingerprints.add(row.rowFingerprint);
    uniqueRows.push(row);
    departments[row.normalizedDepartment] = (departments[row.normalizedDepartment] ?? 0) + 1;
    statuses[row.normalizedStatus]++;
    if (row.normalizedStatus === 'UNKNOWN') {
      unknownStatusRows++;
      issues.push({ rowNumber: row.rowNumber, code: 'UNKNOWN_STATUS', message: `Status não reconhecido: ${row.status}` });
    }
    const indicators = [row.normalizedOnTime, row.normalizedCompletedWithFine, row.normalizedCompletedLate];
    let performanceError: string | null = null;
    if (indicators.some((value) => value === null)) {
      performanceError = 'Os campos No prazo, Multa e Concluída em atraso aceitam somente Sim ou Não.';
    } else if (row.normalizedStatus !== 'DISREGARDED') {
      const onTime = row.normalizedOnTime!;
      const fine = row.normalizedCompletedWithFine!;
      const late = row.normalizedCompletedLate!;
      if (row.normalizedStatus === 'COMPLETED' && onTime && (fine || late)) {
        performanceError = 'Tarefa no prazo não pode estar marcada com multa ou conclusão em atraso.';
      } else if (row.normalizedStatus === 'COMPLETED' && !onTime && fine === late) {
        performanceError = 'Tarefa concluída fora do prazo deve indicar somente Multa ou Concluída em atraso.';
      } else if (row.normalizedStatus === 'OPEN' && (fine || late)) {
        performanceError = 'Tarefa aberta não pode estar marcada como concluída com multa ou em atraso.';
      }
    }
    if (performanceError) {
      invalidPerformanceRows++;
      issues.push({ rowNumber: row.rowNumber, code: 'INVALID_PERFORMANCE_FLAGS', message: performanceError });
    }
    if (row.normalizedOnTime === true) performance.onTime++;
    if (row.normalizedCompletedWithFine === true) performance.withFine++;
    if (row.normalizedCompletedLate === true) performance.completedLate++;
    if (options.knownResponsibleAliases && !options.knownResponsibleAliases.has(row.normalizedResponsible)) {
      unmappedResponsibleRows++;
      issues.push({ rowNumber: row.rowNumber, code: 'UNMAPPED_RESPONSIBLE', message: 'Responsável precisa ser vinculado a um funcionário.' });
    }
    if (options.knownDepartments && !options.knownDepartments.has(row.normalizedDepartment)) {
      unmappedDepartmentRows++;
      issues.push({ rowNumber: row.rowNumber, code: 'UNMAPPED_DEPARTMENT', message: 'Departamento precisa ser vinculado.' });
    }
    const group = identityGroups.get(row.identityKey) ?? [];
    group.push(row);
    identityGroups.set(row.identityKey, group);
  }

  const ambiguousIdentityKeys = new Set(
    [...identityGroups.entries()].filter(([, group]) => new Set(group.map((row) => row.rowFingerprint)).size > 1).map(([key]) => key),
  );
  for (const row of uniqueRows) {
    if (ambiguousIdentityKeys.has(row.identityKey)) {
      issues.push({ rowNumber: row.rowNumber, code: 'AMBIGUOUS_IDENTITY', message: 'Mais de uma linha diferente possui a mesma identidade sugerida.' });
    }
  }

  let newRows = 0;
  let updatedRows = 0;
  for (const row of uniqueRows) {
    const previous = options.existingTasks?.get(row.identityKey);
    if (!previous) newRows++;
    else if (previous.rowFingerprint !== row.rowFingerprint) updatedRows++;
  }

  const ambiguousRows = uniqueRows.filter((row) => ambiguousIdentityKeys.has(row.identityKey)).length;
  const canPublish = ambiguousRows === 0 && unknownStatusRows === 0 && unmappedResponsibleRows === 0 && unmappedDepartmentRows === 0 && invalidPerformanceRows === 0;
  return {
    mode,
    totalRows: rows.length,
    uniqueRows: uniqueRows.length,
    newRows,
    updatedRows,
    exactDuplicateRows,
    ambiguousRows,
    unknownStatusRows,
    unmappedResponsibleRows,
    unmappedDepartmentRows,
    invalidPerformanceRows,
    canPublish,
    departments,
    statuses,
    rawPerformance,
    performance,
    issues,
    rows: uniqueRows,
  };
}

