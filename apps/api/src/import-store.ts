import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildDashboardSnapshot, buildImportPreview, emptySnapshot, initialPointRules, taskDate, taskTypeKey, type PointRules, type DashboardSnapshot, type ImportPreview, type NormalizedTaskRow } from '@exito/shared';

type Mode = 'normal' | 'reprocess';
interface Batch {
  fileHash: string;
  periodStart: string;
  periodEnd: string;
  dataThrough: string;
  rows: NormalizedTaskRow[];
}
const periodKey = (item: Pick<Batch, 'periodStart' | 'periodEnd'>) => `${item.periodStart}:${item.periodEnd}`;
const batchKey = (item: Batch) => `${periodKey(item)}:${item.dataThrough}:${item.fileHash}`;
export interface PointState {
  rules: PointRules;
  batches: Batch[];
  periods: Record<string, DashboardSnapshot>;
  versions: Record<string, PointRules>;
  revision: number;
}

interface StagedImport {
  id: string;
  companyId: string;
  fileHash: string;
  fileName: string;
  periodStart: string;
  periodEnd: string;
  referenceDate: string;
  preview: ImportPreview;
  projectedTotals: DashboardSnapshot['totals'];
  weighted?: { batch: Batch; mode: Mode; revision: number; rules: PointRules; newTypes: string[]; snapshot: DashboardSnapshot };
  createdAt: number;
  publishedAt: number | null;
}

interface PersistedImportState {
  version: 1 | 2;
  publishedHashes: string[];
  tasks: Record<string, NormalizedTaskRow[]>;
  snapshots: Record<string, DashboardSnapshot>;
  points?: Record<string, PointState>;
}

export class ImportStore {
  private readonly staged = new Map<string, StagedImport>();
  private readonly publishedHashes = new Set<string>();
  private readonly tasks = new Map<string, Map<string, NormalizedTaskRow>>();
  private readonly snapshots = new Map<string, DashboardSnapshot>();
  private readonly listeners = new Map<string, Set<(snapshot: DashboardSnapshot) => void>>();
  private readonly points = new Map<string, PointState>();

  constructor(private readonly storagePath?: string) {
    this.load();
  }

  private pointState(companyId: string): PointState {
    return this.points.get(companyId) ?? { rules: initialPointRules(), batches: [], periods: {}, versions: {}, revision: 0 };
  }

  getRules(companyId: string): PointRules {
    return this.pointState(companyId).rules;
  }

  setPersistedPointState(companyId: string, state: PointState | null): void {
    if (state) this.points.set(companyId, state);
    else this.points.delete(companyId);
  }

  getPersistedPointState(companyId: string): PointState {
    return this.pointState(companyId);
  }

  notifySnapshot(companyId: string): void {
    const snapshot = this.getSnapshot(companyId);
    for (const listener of this.listeners.get(companyId) ?? []) listener(snapshot);
  }

  saveRules(companyId: string, version: number, penalties: NonNullable<PointRules['penalties']>, changes: Array<{ code: string; weight: number; active: boolean }>): PointRules {
    const state = this.pointState(companyId);
    if (version !== state.rules.version) throw new Error('As regras mudaram. Recarregue a página antes de salvar.');
    const byCode = new Map(changes.map((change) => [change.code, change]));
    if (byCode.size !== changes.length || changes.some(({ code }) => !state.rules.types.some((type) => type.code === code))) {
      throw new Error('O cadastro contém código inválido ou repetido.');
    }
    const rules = { version: version + 1, penalties, types: state.rules.types.map((type) => ({ ...type, ...byCode.get(type.code) })) };
    this.commitPoints(companyId, { ...state, rules, revision: state.revision + 1 });
    return rules;
  }

  private commitPoints(companyId: string, next: PointState): void {
    const previous = this.points.get(companyId);
    this.points.set(companyId, next);
    try { this.persist(); } catch (error) {
      if (previous) this.points.set(companyId, previous);
      else this.points.delete(companyId);
      throw error;
    }
  }

  getLastCutoff(companyId: string): string | null {
    return this.pointState(companyId).batches.reduce<string | null>((latest, batch) => !latest || batch.dataThrough > latest ? batch.dataThrough : latest, null);
  }

  getPeriods(companyId: string) {
    const state = this.pointState(companyId);
    const periods = { ...state.periods };
    const legacy = this.snapshots.get(companyId);
    if (legacy?.periodStart && legacy.periodEnd) {
      const key = periodKey({ periodStart: legacy.periodStart, periodEnd: legacy.periodEnd });
      periods[key] ??= legacy;
    }
    return periods;
  }

  snapshotFor(batches: Batch[], period: Batch, rules: PointRules, previous?: DashboardSnapshot, keepWeightedRanking = false): DashboardSnapshot {
    const rows = new Map<string, NormalizedTaskRow>();
    const completedAt = new Map<string, string>();
    const matching = batches.filter((batch) => periodKey(batch) === periodKey(period)).sort((a, b) => a.dataThrough.localeCompare(b.dataThrough));
    for (const batch of matching) {
      for (const row of batch.rows) {
        rows.set(row.identityKey, row);
        if (row.normalizedStatus === 'COMPLETED' && !completedAt.has(row.identityKey)) completedAt.set(row.identityKey, batch.dataThrough);
      }
    }
    return buildDashboardSnapshot({
      rows: [...rows.values()], periodStart: period.periodStart, periodEnd: period.periodEnd,
      referenceDate: matching.at(-1)!.dataThrough, productivity: { rules, completedAt }, keepWeightedRanking, ...(previous ? { previous } : {}),
    });
  }

  private mergeBatches(batches: Batch[], batch: Batch, mode: Mode): Batch[] {
    if (batches.some((item) => batchKey(item) === batchKey(batch))) return batches;
    const sameCut = (item: Batch) => periodKey(item) === periodKey(batch) && item.dataThrough === batch.dataThrough;
    if (mode === 'reprocess') return [...batches.filter((item) => !sameCut(item)), batch];
    return [...batches, batch];
  }

  stage(input: { companyId: string; fileName: string; buffer: Buffer; periodStart: string; periodEnd: string; referenceDate: string; rows: Parameters<typeof buildImportPreview>[0]; mode?: Mode }): StagedImport {
    const fileHash = createHash('sha256').update(input.buffer).digest('hex');
    if (input.mode) {
      const state = this.pointState(input.companyId);
      const last = this.getLastCutoff(input.companyId);
      const batch = { fileHash, periodStart: input.periodStart, periodEnd: input.periodEnd, dataThrough: input.referenceDate, rows: [] as NormalizedTaskRow[] };
      const isDuplicate = state.batches.some((old) => batchKey(old) === batchKey(batch));
      if (input.mode === 'normal' && last && input.referenceDate < last && !isDuplicate) {
        throw new Error('A data de corte é anterior à última publicada. Use Reprocessar competência.');
      }
      if (input.mode === 'normal' && !isDuplicate && state.batches.some((old) => periodKey(old) === periodKey(batch) && old.dataThrough === batch.dataThrough)) {
        throw new Error('Já existe um arquivo para este corte. Use Reprocessar competência para substituir.');
      }
      const existingTasks = new Map<string, NormalizedTaskRow>();
      for (const old of [...state.batches].sort((a, b) => a.dataThrough.localeCompare(b.dataThrough))) {
        if (periodKey(old) === periodKey(batch) && old.dataThrough <= batch.dataThrough) {
          for (const row of old.rows) existingTasks.set(row.identityKey, row);
        }
      }
      const preview = buildImportPreview(input.rows, { companyId: input.companyId, existingTasks });
      batch.rows = preview.rows.filter((row) => {
        const due = taskDate(row.dueDate);
        return due && due >= batch.periodStart && due <= batch.periodEnd;
      });
      const key = periodKey(batch);
      const sourceRules = input.mode === 'normal' ? state.versions[key] ?? state.rules : state.rules;
      const known = new Set(sourceRules.types.map((type) => taskTypeKey(type.name)));
      const discovered = new Map<string, string>();
      for (const item of this.mergeBatches(state.batches, batch, input.mode)) {
        if (periodKey(item) !== key) continue;
        for (const row of item.rows) {
          const type = taskTypeKey(row.taskName);
          if (row.normalizedStatus !== 'DISREGARDED' && !known.has(type)) discovered.set(type, row.taskName);
        }
      }
      const rules = { ...sourceRules, types: [...sourceRules.types] };
      const catalogCodes = new Set([...state.rules.types, ...rules.types].map(({ code }) => code));
      const catalogByName = new Map(state.rules.types.map((type) => [taskTypeKey(type.name), type]));
      for (const [key, name] of discovered) {
        const existing = catalogByName.get(key);
        let next = catalogCodes.size + 1;
        while (catalogCodes.has(`T${String(next).padStart(3, '0')}`)) next++;
        const code = existing?.code ?? `T${String(next).padStart(3, '0')}`;
        rules.types.push({ code, name, weight: 1, active: true });
        catalogCodes.add(code);
      }
      if (!rules.penalties) {
        preview.canPublish = false;
        preview.issues.push({ rowNumber: 0, code: 'POINT_RULES_REQUIRED', message: 'Salve os três descontos em Regras de pontuação antes de publicar.' });
      }
      const previous = state.periods[key];
      const keepWeightedRanking = input.mode === 'normal' && previous?.methodology === 'WEIGHTED_PRODUCTIVITY_V1';
      const snapshot = isDuplicate && input.mode === 'normal' ? previous! : this.snapshotFor(
        this.mergeBatches(state.batches, batch, input.mode), batch, rules, previous, keepWeightedRanking,
      );
      const staged: StagedImport = {
        id: randomUUID(), companyId: input.companyId, fileHash, fileName: input.fileName, periodStart: input.periodStart, periodEnd: input.periodEnd,
        referenceDate: input.referenceDate, preview, projectedTotals: snapshot.totals, createdAt: Date.now(), publishedAt: null,
        weighted: { batch, mode: input.mode, rules, revision: state.revision, newTypes: [...discovered.values()], snapshot },
      };
      this.staged.set(staged.id, staged);
      this.cleanup();
      return staged;
    }
    if (this.publishedHashes.has(`${input.companyId}:${fileHash}`)) throw new Error('Este arquivo já foi publicado para a empresa.');
    const existingTasks = this.tasks.get(input.companyId) ?? new Map<string, NormalizedTaskRow>();
    const preview = buildImportPreview(input.rows, { companyId: input.companyId, existingTasks });
    const projectedTasks = new Map(existingTasks);
    for (const row of preview.rows) projectedTasks.set(row.identityKey, row);
    const projectedTotals = buildDashboardSnapshot({
      rows: [...projectedTasks.values()],
      periodStart: input.periodStart,
      periodEnd: input.periodEnd,
      referenceDate: input.referenceDate,
    }).totals;
    const staged: StagedImport = {
      id: randomUUID(), companyId: input.companyId, fileHash, fileName: input.fileName,
      periodStart: input.periodStart, periodEnd: input.periodEnd, referenceDate: input.referenceDate, preview, projectedTotals,
      createdAt: Date.now(), publishedAt: null,
    };
    this.staged.set(staged.id, staged);
    this.cleanup();
    return staged;
  }

  publish(id: string, companyId: string, notify = true): StagedImport {
    const staged = this.staged.get(id);
    if (!staged || staged.companyId !== companyId) throw new Error('Importação não encontrada.');
    if (staged.publishedAt) throw new Error('Importação já publicada.');
    if (!staged.preview.canPublish) throw new Error('Resolva as pendências antes de publicar.');
    if (staged.weighted) {
      const { batch, mode, revision, rules, snapshot } = staged.weighted;
      const state = this.pointState(companyId);
      const batches = this.mergeBatches(state.batches, batch, mode);
      const key = periodKey(batch);
      const reprocessChangedRule = mode === 'reprocess' &&
        (state.versions[key]?.version !== rules.version || state.periods[key]?.methodology !== snapshot.methodology);
      if (batches !== state.batches || reprocessChangedRule) {
        if (revision !== state.revision) throw new Error('Os dados mudaram desde a prévia. Analise a planilha novamente.');
        const known = new Set(state.rules.types.map((type) => taskTypeKey(type.name)));
        const added = rules.types.filter((type) => !known.has(taskTypeKey(type.name)));
        this.commitPoints(companyId, {
          batches, revision: state.revision + 1,
          periods: { ...state.periods, [key]: snapshot }, versions: { ...state.versions, [key]: rules },
          rules: { ...state.rules, types: [...state.rules.types, ...added] },
        });
        if (notify) this.notifySnapshot(companyId);
      }
      if (notify) this.finishWeightedPublish(staged);
      return staged;
    }
    const target = this.tasks.get(companyId) ?? new Map<string, NormalizedTaskRow>();
    for (const row of staged.preview.rows) target.set(row.identityKey, row);
    this.tasks.set(companyId, target);
    this.publishedHashes.add(`${companyId}:${staged.fileHash}`);
    staged.publishedAt = Date.now();
    const previous = this.snapshots.get(companyId);
    const snapshot = buildDashboardSnapshot({
      rows: [...target.values()],
      periodStart: staged.periodStart,
      periodEnd: staged.periodEnd,
      referenceDate: staged.referenceDate,
      ...(previous ? { previous } : {}),
    });
    this.snapshots.set(companyId, snapshot);
    this.persist();
    for (const listener of this.listeners.get(companyId) ?? []) listener(snapshot);
    return staged;
  }

  finishWeightedPublish(staged: StagedImport): void {
    staged.publishedAt = Date.now();
    this.staged.delete(staged.id);
  }

  getSnapshot(companyId: string): DashboardSnapshot {
    return Object.entries(this.getPeriods(companyId)).sort(([a], [b]) => b.localeCompare(a))[0]?.[1] ?? emptySnapshot;
  }

  subscribe(companyId: string, listener: (snapshot: DashboardSnapshot) => void): () => void {
    const companyListeners = this.listeners.get(companyId) ?? new Set();
    companyListeners.add(listener);
    this.listeners.set(companyId, companyListeners);
    return () => companyListeners.delete(listener);
  }

  get(id: string, companyId: string): StagedImport | undefined {
    const staged = this.staged.get(id);
    return staged?.companyId === companyId ? staged : undefined;
  }

  private cleanup(): void {
    const expiry = Date.now() - 30 * 60_000;
    for (const [id, item] of this.staged) if (!item.publishedAt && item.createdAt < expiry) this.staged.delete(id);
  }

  private load(): void {
    if (!this.storagePath || !existsSync(this.storagePath)) return;
    const state = JSON.parse(readFileSync(this.storagePath, 'utf8')) as PersistedImportState;
    if (state.version !== 1 && state.version !== 2) throw new Error('Versão do armazenamento local não suportada.');
    for (const hash of state.publishedHashes) this.publishedHashes.add(hash);
    for (const [companyId, rows] of Object.entries(state.tasks)) this.tasks.set(companyId, new Map(rows.map((row) => [row.identityKey, row])));
    for (const [companyId, snapshot] of Object.entries(state.snapshots)) this.snapshots.set(companyId, snapshot);
    for (const [companyId, value] of Object.entries(state.points ?? {})) this.points.set(companyId, value);
  }

  private persist(): void {
    if (!this.storagePath) return;
    mkdirSync(path.dirname(this.storagePath), { recursive: true });
    const state: PersistedImportState = {
      version: 2,
      publishedHashes: [...this.publishedHashes],
      tasks: Object.fromEntries([...this.tasks].map(([companyId, rows]) => [companyId, [...rows.values()]])),
      snapshots: Object.fromEntries(this.snapshots),
      points: Object.fromEntries(this.points),
    };
    const temporary = `${this.storagePath}.tmp`;
    writeFileSync(temporary, JSON.stringify(state), { encoding: 'utf8', mode: 0o600 });
    renameSync(temporary, this.storagePath);
  }
}

