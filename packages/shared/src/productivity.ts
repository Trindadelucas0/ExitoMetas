import { normalizeText } from './normalization.js';
import type { NormalizedTaskRow } from './types.js';

export interface TaskWeight { code: string; name: string; weight: number; active: boolean }
export interface PointRules {
  version: number;
  types: TaskWeight[];
  penalties: { fine: number; late: number; openOverdue: number } | null;
}

const catalog: Array<[string, number]> = [
  ['Parcelamento PGFN 10/2026', 2], ['Recálculo de parcelamento', 2],
  ['Emissão de nota fiscal', 2], ['Guia de parcelamento', 1],
  ['Baixar notas — Regime Normal', 10], ['Baixar notas — Simples Nacional', 10],
  ['Conferência de documentação contábil — Lucro Real e Presumido', 4],
  ['DAS MEI — Guilherme e José', 2], ['Parcelamento MEI', 2],
  ['Baixar guias — Simples Nacional', 4], ['Baixar guias — PGFN', 4],
  ['Baixar guias — Estadual', 4], ['Baixar guias — Simples Nacional PERT', 4],
  ['DARF IRRF PF — Aluguel', 4], ['SPED ICMS/IPI — Simples Nacional', 8],
  ['Importação mensal do dashboard', 4], ['Recepção do livro SPED ICMS/IPI', 10],
  ['Envio de documentação — Tania Lino', 1], ['Recálculo de guia DAS', 10],
  ['Procuração para Êxito — Empresas de serviço', 2],
  ['Mensagem EFD-Reinf aos clientes no Messenger', 2],
  ['Contato com contabilidade anterior — Grupo Velas', 2],
  ['Cadastro de tarefa no Gestta — Grupo Velas', 2],
  ['Parametrização Domínio Fiscal — Grupo Velas Simples Nacional', 2],
  ['Conferência dos parcelamentos', 2],
];

export function initialPointRules(): PointRules {
  return { version: 0, penalties: null, types: catalog.map(([name, weight], index) => ({
    code: `T${String(index + 1).padStart(3, '0')}`, name, weight, active: true,
  })) };
}

export function taskTypeKey(name: string): string {
  return normalizeText(name.replace(/[–—]/g, '-'));
}

export function taskDate(value: string): string | null {
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const br = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return br ? `${br[3]}-${br[2]!.padStart(2, '0')}-${br[1]!.padStart(2, '0')}` : null;
}

export function productivityByPerson(rows: NormalizedTaskRow[], rules: PointRules, completedAt: ReadonlyMap<string, string>) {
  const weights = new Map(rules.types.map((type) => [taskTypeKey(type.name), type.active ? type.weight : 0]));
  const people = new Map<string, Map<string, { weight: number; count: number; credit: number; penalties: number }>>();
  for (const row of rows) {
    if (row.normalizedStatus === 'DISREGARDED') continue;
    const key = taskTypeKey(row.taskName);
    const weight = weights.get(key) ?? 1;
    if (!weight) continue;
    const types = people.get(row.normalizedResponsible) ?? new Map();
    people.set(row.normalizedResponsible, types);
    const type = types.get(key) ?? { weight, count: 0, credit: 0, penalties: 0 };
    types.set(key, type);
    type.count++;
    const observed = completedAt.get(row.identityKey);
    const due = taskDate(row.dueDate)!;
    if (row.normalizedStatus === 'COMPLETED' && observed) {
      type.credit += observed < due ? 1 : observed === due ? 0.8 : 0;
    }
    const penalties = rules.penalties;
    if (penalties) {
      if (row.normalizedStatus === 'COMPLETED' && row.normalizedCompletedWithFine) type.penalties += penalties.fine;
      if (row.normalizedStatus === 'COMPLETED' && row.normalizedCompletedLate) type.penalties += penalties.late;
      if (row.normalizedStatus === 'OPEN' && row.normalizedOnTime === false) type.penalties += penalties.openOverdue;
    }
  }
  const round = (value: number) => Number(value.toFixed(2));
  return new Map([...people].map(([key, types]) => {
    const active = [...types.values()];
    const totalWeight = active.reduce((sum, type) => sum + type.weight, 0);
    const earned = active.reduce((sum, type) => sum + 1000 * type.weight / totalWeight * type.credit / type.count, 0);
    const penalties = active.reduce((sum, type) => sum + type.penalties, 0);
    const netPoints = round(earned - penalties);
    return [key, { earnedPoints: round(earned), penaltyPoints: round(penalties), netPoints, productivityRate: round(netPoints / 10) }];
  }));
}
