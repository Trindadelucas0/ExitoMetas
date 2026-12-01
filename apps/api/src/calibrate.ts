import { readFile } from 'node:fs/promises';
import { buildDashboardSnapshot, buildImportPreview, normalizeStatus, normalizeText, normalizeYesNo } from '@exito/shared';
import { parseTaskWorkbook } from './excel-parser.js';

const filePath = process.argv[2];
if (!filePath) throw new Error('Uso: npm run calibrate -w @exito/api -- <arquivo.xlsx>');
const parsed = await parseTaskWorkbook(await readFile(filePath));
const preview = buildImportPreview(parsed.rows, { companyId: 'calibration' });
const responsibleCount = new Set(parsed.rows.map((row) => normalizeText(row.responsible))).size;
const snapshot = buildDashboardSnapshot({ rows: preview.rows, periodStart: '2026-11-01', periodEnd: '2026-11-30', referenceDate: '2026-11-26' });
const rawStatuses = parsed.rows.reduce((counts, row) => {
  counts[normalizeStatus(row.status)]++;
  return counts;
}, { OPEN: 0, COMPLETED: 0, DISREGARDED: 0, UNKNOWN: 0 });
const rawPerformance = parsed.rows.reduce((counts, row) => {
  if (normalizeYesNo(row.onTime)) counts.onTime++;
  if (normalizeYesNo(row.completedWithFine)) counts.withFine++;
  if (normalizeYesNo(row.completedLate)) counts.completedLate++;
  return counts;
}, { onTime: 0, withFine: 0, completedLate: 0 });
console.log(JSON.stringify({
  sheetName: parsed.sheetName,
  headerRow: parsed.headerRow,
  totalRows: preview.totalRows,
  uniqueRows: preview.uniqueRows,
  exactDuplicateRows: preview.exactDuplicateRows,
  requiredBlankRows: 0,
  departmentCount: Object.keys(preview.departments).length,
  responsibleCount,
  rawStatuses,
  rawPerformance,
  kpis: snapshot.totals,
  statuses: preview.statuses,
  performance: preview.performance,
  invalidPerformanceRows: preview.invalidPerformanceRows,
  canPublish: preview.canPublish,
  methodology: snapshot.methodology,
  ranking: snapshot.ranking.map(({ displayName, rankingEligibility, onTimeRate, completedTasks, fineTasks, completedLateTasks, openOverdueTasks, disqualificationReasons }) => ({ displayName, rankingEligibility, onTimeRate, completedTasks, fineTasks, completedLateTasks, openOverdueTasks, disqualificationReasons })),
  departments: preview.departments,
}, null, 2));

