import { timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import Fastify, { type FastifyRequest } from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import sensible from '@fastify/sensible';
import { z } from 'zod';
import pg from 'pg';
import { loadConfig } from './config.js';
import { parseTaskWorkbook } from './excel-parser.js';
import { ImportStore, type PointState } from './import-store.js';
import { AuthService, type Role } from './auth.js';

const config = loadConfig();
const app = Fastify({ logger: { redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers.set-cookie'] }, bodyLimit: config.MAX_UPLOAD_MB * 1024 * 1024 });
const localStatePath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../.data/import-store.json');
const useDatabase = Boolean(config.DATABASE_URL);
const imports = new ImportStore(useDatabase ? undefined : localStatePath);
const authService = new AuthService(config);
const pool = useDatabase ? new pg.Pool({ connectionString: config.DATABASE_URL }) : null;

async function withCompany<T>(companyId: string, write: boolean, run: () => T): Promise<T> {
  if (!pool) return run();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.company_id', $1, true)", [companyId]);
    if (write) await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [companyId]);
    const { rows } = await client.query<{ state: PointState }>('SELECT state FROM productivity_state WHERE company_id = $1', [companyId]);
    imports.setPersistedPointState(companyId, rows[0]?.state ?? null);
    const result = run();
    if (write) {
      const state = imports.getPersistedPointState(companyId);
      await client.query('INSERT INTO productivity_state(company_id, state) VALUES ($1,$2) ON CONFLICT (company_id) DO UPDATE SET state = EXCLUDED.state', [companyId, state]);
    }
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

const date = z.iso.date();
const points = z.number().min(0).max(1000000);

await app.register(sensible);
await app.register(helmet, { contentSecurityPolicy: false });
await app.register(cookie, { secret: config.SESSION_SECRET, hook: 'onRequest' });
await app.register(cors, { origin: [config.APP_ORIGIN, config.TV_ORIGIN], credentials: true, methods: ['GET', 'POST', 'PATCH', 'DELETE'] });
await app.register(rateLimit, { max: 120, timeWindow: '1 minute' });
await app.register(multipart, {
  limits: { files: 1, fileSize: config.MAX_UPLOAD_MB * 1024 * 1024, fields: 5 },
  attachFieldsToBody: false,
});

app.setErrorHandler((error, request, reply) => {
  request.log.error({ err: error }, 'request failed');
  const safeError = error instanceof Error ? error : new Error('Falha desconhecida.');
  const statusCandidate = 'statusCode' in safeError && typeof safeError.statusCode === 'number' ? safeError.statusCode : 400;
  const statusCode = statusCandidate < 500 ? statusCandidate : 500;
  reply.status(statusCode).send({ success: false, error: { code: 'REQUEST_FAILED', message: statusCode >= 500 ? 'Não foi possível concluir a operação.' : safeError.message } });
});

async function requireRole(request: FastifyRequest, allowed: Role[]) {
  const auth = await authService.authenticate(request);
  if (!allowed.includes(auth.role)) throw app.httpErrors.forbidden('Sem permissão para esta operação.');
  return auth;
}

app.addHook('onRequest', async (request) => {
  if (!['POST','PUT','PATCH','DELETE'].includes(request.method)) return;
  const origin=request.headers.origin;
  if(origin && ![config.APP_ORIGIN,config.TV_ORIGIN].includes(origin)) throw app.httpErrors.forbidden('Origem não permitida.');
});

app.get('/health', async () => ({ status: 'ok', service: 'exito-league-api', demoMode: config.DEMO_MODE }));
app.post('/api/v1/auth/login', { config:{rateLimit:{max:5,timeWindow:'1 minute'}} }, async (request,reply)=>{
  const input=z.object({email:z.string().email(),password:z.string().min(8).max(128)}).parse(request.body);
  try{const session=await authService.login(input.email,input.password,reply);return {success:true,data:{email:session.email,role:session.role}}}catch{throw app.httpErrors.unauthorized('E-mail ou senha inválidos.');}
});
app.post('/api/v1/auth/logout', async (request,reply)=>{await authService.logout(request,reply);return {success:true};});
app.get('/api/v1/dashboard', async (request) => {
  const auth = await authService.authenticate(request);
  return { success: true, data: await withCompany(auth.companyId, false, () => imports.getSnapshot(auth.companyId)) };
});
app.get('/api/v1/ranking-periods', async (request) => {
  const { companyId } = await requireRole(request, ['ADMIN', 'MANAGER']);
  const { period } = z.object({ period: z.string().regex(/^\d{4}-\d{2}-\d{2}:\d{4}-\d{2}-\d{2}$/).optional() }).parse(request.query);
  return { success: true, data: await withCompany(companyId, false, () => {
    const periods = imports.getPeriods(companyId);
    if (!period) return Object.keys(periods).sort().reverse();
    if (!periods[period]) throw app.httpErrors.notFound('Competência não encontrada.');
    return periods[period];
  }) };
});
app.get('/api/v1/point-rules', async (request) => {
  const { companyId, role } = await requireRole(request, ['ADMIN', 'MANAGER']);
  return { success: true, data: { rules: await withCompany(companyId, false, () => imports.getRules(companyId)), canEdit: role === 'ADMIN' } };
});
app.patch('/api/v1/point-rules', async (request) => {
  const { companyId } = await requireRole(request, ['ADMIN']);
  const body = z.object({
    version: z.number().int().nonnegative(),
    penalties: z.object({ fine: points, late: points, openOverdue: points }),
    types: z.array(z.object({ code: z.string().regex(/^T\d+$/), weight: points.positive(), active: z.boolean() })).max(10000),
  }).parse(request.body);
  return { success: true, data: await withCompany(companyId, true, () => imports.saveRules(companyId, body.version, body.penalties, body.types)) };
});
app.get('/api/v1/imports/cutoff', async (request) => {
  const { companyId } = await requireRole(request, ['ADMIN', 'MANAGER']);
  return { success: true, data: await withCompany(companyId, false, () => imports.getLastCutoff(companyId)) };
});

app.post('/api/v1/imports/preview', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (request, reply) => {
  const auth = await requireRole(request, ['ADMIN', 'MANAGER']);
  const part = await request.file();
  if (!part) throw app.httpErrors.badRequest('Selecione uma planilha .xlsx.');
  if (part.mimetype !== 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' || !part.filename.toLowerCase().endsWith('.xlsx')) {
    throw app.httpErrors.badRequest('Apenas arquivos .xlsx são permitidos.');
  }
  const buffer = await part.toBuffer();
  const fields = part.fields as Record<string, { value?: unknown }>;
  const input = z.object({ periodStart: date, periodEnd: date, dataThrough: date, mode: z.enum(['normal', 'reprocess']).default('normal') })
    .refine((value) => value.periodStart <= value.periodEnd, { message: 'A data inicial não pode ser posterior à data final.' })
    .refine((value) => value.periodStart.slice(0, 7) === value.periodEnd.slice(0, 7), { message: 'Selecione um intervalo dentro de um único mês.' })
    .parse({ periodStart: fields.periodStart?.value, periodEnd: fields.periodEnd?.value, dataThrough: fields.dataThrough?.value, mode: fields.mode?.value });
  const todayParts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const partValue = (type: Intl.DateTimeFormatPartTypes) => todayParts.find((part) => part.type === type)?.value ?? '';
  const referenceDate = `${partValue('year')}-${partValue('month')}-${partValue('day')}`;
  if (input.dataThrough > referenceDate) throw app.httpErrors.badRequest('Informe uma data de corte até hoje.');
  const parsed = await parseTaskWorkbook(buffer);
  const staged = await withCompany(auth.companyId, false, () => imports.stage({ companyId: auth.companyId, fileName: part.filename, buffer, periodStart: input.periodStart, periodEnd: input.periodEnd, referenceDate: input.dataThrough, mode: input.mode, rows: parsed.rows }));
  return reply.status(201).send({ success: true, data: { importId: staged.id, fileHash: staged.fileHash, sheetName: parsed.sheetName, periodStart: staged.periodStart, periodEnd: staged.periodEnd, dataThrough: staged.referenceDate, projectedTotals: staged.projectedTotals, projectedRanking: staged.weighted?.snapshot.ranking, methodology: staged.weighted?.snapshot.methodology, newTypes: staged.weighted?.newTypes ?? [], ruleVersion: staged.weighted?.rules.version, ...staged.preview, rows: undefined } });
});

app.post('/api/v1/imports/:id/publish', async (request, reply) => {
  const auth = await requireRole(request, ['ADMIN']);
  const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
  const result = await withCompany(auth.companyId, true, () => imports.publish(id, auth.companyId, !pool));
  if (pool) {
    imports.finishWeightedPublish(result);
    imports.notifySnapshot(auth.companyId);
  }
  return reply.send({ success: true, data: { importId: result.id, publishedAt: new Date(result.publishedAt!).toISOString(), uniqueRows: result.preview.uniqueRows } });
});

app.get('/api/v1/tv/events', async (request, reply) => {
  const token = String(request.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
  const configured = process.env.TV_DEVICE_TOKEN;
  const requireTvToken = !config.DEMO_MODE || Boolean(configured);
  if (requireTvToken && (!configured || token.length !== configured.length || !timingSafeEqual(Buffer.from(token), Buffer.from(configured)))) {
    throw app.httpErrors.unauthorized('Dispositivo não autorizado.');
  }
  const companyId = config.DEMO_MODE
    ? (config.TV_COMPANY_ID ?? String(request.headers['x-company-id'] ?? '00000000-0000-4000-8000-000000000001'))
    : z.uuid().parse(config.TV_COMPANY_ID);
  const snapshot = await withCompany(companyId, false, () => imports.getSnapshot(companyId));
  reply.raw.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' });
  const sendSnapshot = (snapshot: ReturnType<typeof imports.getSnapshot>) => reply.raw.write(`event: snapshot\ndata: ${JSON.stringify(snapshot)}\n\n`);
  sendSnapshot(snapshot);
  const unsubscribe = imports.subscribe(companyId, sendSnapshot);
  const heartbeat = setInterval(() => reply.raw.write(`event: heartbeat\ndata: ${Date.now()}\n\n`), 25_000);
  request.raw.on('close', () => { clearInterval(heartbeat); unsubscribe(); });
  return reply;
});

const address = await app.listen({ port: config.PORT, host: config.HOST });
app.log.info({ address }, 'Êxito League API started');

