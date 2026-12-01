import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import pg from 'pg';
import { loadConfig } from './config.js';

const config = loadConfig();
if (!config.DATABASE_URL) throw new Error('DATABASE_URL é obrigatória para migrations.');
const client = new pg.Client({ connectionString: config.DATABASE_URL });
await client.connect();
try {
  const migrationsDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../database/migrations');
  const migrations = (await readdir(migrationsDirectory)).filter((file) => file.endsWith('.sql')).sort();
  for (const migration of migrations) {
    await client.query(await readFile(path.join(migrationsDirectory, migration), 'utf8'));
    console.log(`Migration ${migration} aplicada.`);
  }
} finally {
  await client.end();
}

