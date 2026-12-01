import type { NormalizedTaskRow, RawTaskRow, TaskStatus } from './types.js';

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

export function normalizeStatus(value: string): TaskStatus {
  const status = normalizeText(value);
  if (['ABERTA', 'ABERTAS', 'OPEN'].includes(status)) return 'OPEN';
  if (['CONCLUIDA', 'CONCLUIDAS', 'COMPLETED'].includes(status)) return 'COMPLETED';
  if (['DESCONSIDERADA', 'DESCONSIDERADAS', 'DISREGARDED'].includes(status)) return 'DISREGARDED';
  return 'UNKNOWN';
}

export function normalizeYesNo(value: string): boolean | null {
  const normalized = normalizeText(value);
  if (['SIM', 'YES', 'TRUE'].includes(normalized)) return true;
  if (['NAO', 'NO', 'FALSE'].includes(normalized)) return false;
  return null;
}

export function digest(value: string): string {
  let first = 0x811c9dc5;
  let second = 0x9e3779b9;
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index);
    first = Math.imul(first ^ code, 0x01000193);
    second = Math.imul(second ^ code, 0x85ebca6b);
  }
  return `${(first >>> 0).toString(16).padStart(8, '0')}${(second >>> 0).toString(16).padStart(8, '0')}`;
}

export function normalizeTaskRow(row: RawTaskRow, companyId: string): NormalizedTaskRow {
  const normalizedDepartment = normalizeText(row.department);
  const normalizedTaskName = normalizeText(row.taskName);
  const normalizedResponsible = normalizeText(row.responsible);
  const normalizedOnTime = normalizeYesNo(row.onTime);
  const normalizedCompletedWithFine = normalizeYesNo(row.completedWithFine);
  const normalizedCompletedLate = normalizeYesNo(row.completedLate);
  const identitySource = [companyId, normalizeText(row.clientCode), normalizedDepartment, normalizedTaskName, row.dueDate].join('|');
  const rowSource = [identitySource, normalizeText(row.status), normalizedResponsible, normalizeText(row.clientCnpj), normalizeText(row.onTime), normalizeText(row.completedWithFine), normalizeText(row.completedLate)].join('|');
  return {
    ...row,
    normalizedDepartment,
    normalizedTaskName,
    normalizedResponsible,
    normalizedStatus: normalizeStatus(row.status),
    normalizedOnTime,
    normalizedCompletedWithFine,
    normalizedCompletedLate,
    identityKey: digest(identitySource),
    rowFingerprint: digest(rowSource),
  };
}

