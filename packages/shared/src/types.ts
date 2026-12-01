export const REQUIRED_HEADERS = [
  'Tarefa - Responsável',
  'Empresa - Departamento',
  'Cliente - Código',
  'Cliente - Nome',
  'Cliente - CNPJ',
  'Tarefa - Status',
  'Tarefa - Nome',
  'Tarefa - Data de Vencimento (completa)',
  'Tarefa - No prazo?',
  'Tarefa - Concluída com Multa',
  'Tarefa - Concluída em Atraso',
] as const;

export type ImportMode = 'INCREMENTAL' | 'FULL_SNAPSHOT' | 'PARTIAL';
export type TaskStatus = 'OPEN' | 'COMPLETED' | 'DISREGARDED' | 'UNKNOWN';
export type RankingMovement = 'UP' | 'DOWN' | 'SAME' | 'NEW';
export type RankingEligibility = 'ELIGIBLE' | 'PROVISIONAL' | 'DISQUALIFIED' | 'HIDDEN';

export interface RawTaskRow {
  rowNumber: number;
  responsible: string;
  department: string;
  clientCode: string;
  clientName: string;
  clientCnpj: string;
  status: string;
  taskName: string;
  dueDate: string;
  onTime: string;
  completedWithFine: string;
  completedLate: string;
}

export interface NormalizedTaskRow extends RawTaskRow {
  normalizedResponsible: string;
  normalizedDepartment: string;
  normalizedTaskName: string;
  normalizedStatus: TaskStatus;
  normalizedOnTime: boolean | null;
  normalizedCompletedWithFine: boolean | null;
  normalizedCompletedLate: boolean | null;
  identityKey: string;
  rowFingerprint: string;
}

export interface ImportPreview {
  mode: ImportMode;
  totalRows: number;
  uniqueRows: number;
  newRows: number;
  updatedRows: number;
  exactDuplicateRows: number;
  ambiguousRows: number;
  unknownStatusRows: number;
  unmappedResponsibleRows: number;
  unmappedDepartmentRows: number;
  invalidPerformanceRows: number;
  canPublish: boolean;
  departments: Record<string, number>;
  statuses: Record<TaskStatus, number>;
  rawPerformance: { onTime: number; withFine: number; completedLate: number };
  performance: { onTime: number; withFine: number; completedLate: number };
  issues: Array<{ rowNumber: number; code: string; message: string }>;
  rows: NormalizedTaskRow[];
}

export interface ScoreInput {
  goalProgress: number | null;
  completionRate: number | null;
  qualityScore?: number | null;
}

export interface ScoreResult {
  score: number | null;
  methodology: 'GOAL_COMPLETION' | 'GOAL_COMPLETION_QUALITY' | 'UNAVAILABLE';
  weights: { goal: number; completion: number; quality: number };
}

export type RankingMethod = 'ON_TIME_RATE_V1' | 'WEIGHTED_PRODUCTIVITY_V1' | 'INDIVIDUAL_ON_TIME_V1';

export interface RankingEntry {
  employeeId: string;
  displayName: string;
  department: string;
  avatarUrl?: string;
  score: number | null;
  xp: number;
  goalProgress: number | null;
  completionRate: number | null;
  completedTasks: number;
  eligibleTasks: number;
  openTasks: number;
  overdueTasks: number;
  disregardedTasks: number;
  onTimeRate: number | null;
  onTimeCompletedTasks: number;
  fineTasks: number;
  completedLateTasks: number;
  openOverdueTasks: number;
  rankingEligibility: RankingEligibility;
  disqualificationReasons: string[];
  methodology: RankingMethod;
  officialPoints?: number | null;
  earnedPoints?: number;
  penaltyPoints?: number;
  netPoints?: number;
  productivityRate?: number;
  ruleVersion?: number;
  currentPosition: number | null;
  previousPosition: number | null;
  movement: RankingMovement;
  movementDelta: number | null;
  publicDisplay: 'FULL' | 'ALIAS_AVATAR' | 'HIDDEN';
}

export interface DashboardSnapshot {
  source: 'IMPORT' | 'EMPTY';
  season: string;
  referenceLabel: string;
  updatedAt: string;
  periodStart: string | null;
  periodEnd: string | null;
  methodology: RankingMethod;
  dataThrough?: string;
  ruleVersion?: number;
  totals: {
    tasks: number;
    eligible: number;
    completed: number;
    open: number;
    disregarded: number;
    overdue: number;
    dueToday: number;
    dueNext7Days: number;
    openOnTime: number;
    completionRate: number | null;
    overdueRate: number | null;
    onTimeCompleted: number;
    completedLate: number;
    completedWithFine: number;
    openOverdue: number;
    onTimeRate: number | null;
    classifiedCount: number;
    provisionalCount: number;
    disqualifiedCount: number;
  };
  ranking: RankingEntry[];
  departments: Array<{
    name: string;
    score: number | null;
    completionRate: number | null;
    position: number;
    tasks: number;
    completed: number;
    open: number;
    overdue: number;
    disregarded: number;
    responsibleCount: number;
    onTimeCompleted: number;
    completedLate: number;
    completedWithFine: number;
    openOverdue: number;
    onTimeRate: number | null;
  }>;
}

