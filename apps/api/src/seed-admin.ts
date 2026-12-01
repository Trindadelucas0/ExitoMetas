import argon2 from 'argon2';
import pg from 'pg';
import { z } from 'zod';
import { loadConfig } from './config.js';
const config=loadConfig();
if(!config.DATABASE_URL) throw new Error('DATABASE_URL é obrigatória.');
const input=z.object({SEED_ADMIN_EMAIL:z.string().email(),SEED_ADMIN_PASSWORD:z.string().min(12),SEED_COMPANY_NAME:z.string().min(2).default('Êxito')}).parse(process.env);
const db=new pg.Client({connectionString:config.DATABASE_URL}); await db.connect();
try{await db.query('BEGIN');const company=await db.query<{id:string}>("INSERT INTO companies(name,slug) VALUES($1,'exito') ON CONFLICT(slug) DO UPDATE SET name=excluded.name RETURNING id",[input.SEED_COMPANY_NAME]);const hash=await argon2.hash(input.SEED_ADMIN_PASSWORD,{type:argon2.argon2id});await db.query("INSERT INTO users(company_id,email,password_hash,role) VALUES($1,$2,$3,'ADMIN') ON CONFLICT(company_id,email) DO UPDATE SET password_hash=excluded.password_hash,active=true",[company.rows[0]!.id,input.SEED_ADMIN_EMAIL,hash]);await db.query('COMMIT');console.log('Administrador inicial criado/atualizado.');}catch(error){await db.query('ROLLBACK');throw error}finally{await db.end()}
