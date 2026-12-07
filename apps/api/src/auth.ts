import { createHash, randomBytes } from 'node:crypto';
import pg from 'pg';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AppConfig } from './config.js';

export type Role = 'SUPERADMIN' | 'ADMIN' | 'MANAGER' | 'EMPLOYEE';
export interface AuthContext { userId: string; companyId: string; role: Role; email: string }
const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

export class AuthService {
  private readonly pool: pg.Pool | null;
  constructor(private readonly config: AppConfig) { this.pool = config.DATABASE_URL ? new pg.Pool({ connectionString: config.DATABASE_URL, max: 10 }) : null; }

  async login(email: string, password: string, reply: FastifyReply): Promise<AuthContext> {
    if (!this.pool) throw new Error('Banco de dados indisponível para autenticação.');
    const result = await this.pool.query<{id:string;company_id:string;email:string;password_hash:string;role:Role}>('SELECT id, company_id, email, password_hash, role FROM users WHERE lower(email)=lower($1) AND active=true LIMIT 1', [email]);
    const user = result.rows[0];
    if (!user) throw new Error('E-mail ou senha inválidos.');
    const { default: argon2 } = await import('argon2');
    if (!(await argon2.verify(user.password_hash, password))) throw new Error('E-mail ou senha inválidos.');
    const token = randomBytes(32).toString('base64url');
    await this.pool.query("INSERT INTO sessions (company_id,user_id,token_hash,expires_at) VALUES ($1,$2,$3,now()+interval '12 hours')", [user.company_id,user.id,tokenHash(token)]);
    reply.setCookie('exito_session', token, { httpOnly:true, secure:this.config.NODE_ENV==='production', sameSite:'strict', path:'/', maxAge:12*60*60 });
    return { userId:user.id, companyId:user.company_id, role:user.role, email:user.email };
  }

  async authenticate(request: FastifyRequest): Promise<AuthContext> {
    if (this.config.DEMO_MODE) {
      return {
        userId: '00000000-0000-4000-8000-000000000010',
        companyId: this.config.TV_COMPANY_ID ?? String(request.headers['x-company-id'] ?? '00000000-0000-4000-8000-000000000001'),
        role: 'ADMIN',
        email: 'demo@exito.local',
      };
    }
    if (!this.pool) throw new Error('Sessão obrigatória.');
    const token = request.cookies.exito_session;
    if (!token) throw new Error('Sessão obrigatória.');
    const result = await this.pool.query<{user_id:string;company_id:string;role:Role;email:string}>(`SELECT u.id AS user_id,u.company_id,u.role,u.email FROM sessions s JOIN users u ON u.id=s.user_id AND u.company_id=s.company_id WHERE s.token_hash=$1 AND s.revoked_at IS NULL AND s.expires_at>now() AND u.active=true LIMIT 1`, [tokenHash(token)]);
    const row=result.rows[0];
    if(!row) throw new Error('Sessão inválida ou expirada.');
    return { userId:row.user_id,companyId:row.company_id,role:row.role,email:row.email };
  }

  async logout(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const token=request.cookies.exito_session;
    if(token&&this.pool) await this.pool.query('UPDATE sessions SET revoked_at=now() WHERE token_hash=$1',[tokenHash(token)]);
    reply.clearCookie('exito_session',{path:'/'});
  }
}

