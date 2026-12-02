import { z } from 'zod';

const booleanString = z.enum(['true', 'false']).transform((value) => value === 'true');

export const configSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3333),
  HOST: z.string().min(1).default('0.0.0.0'),
  APP_ORIGIN: z.string().url().default('http://localhost:5173'),
  TV_ORIGIN: z.string().url().default('http://localhost:5174'),
  DATABASE_URL: z.string().url().optional(),
  SESSION_SECRET: z.string().min(32).default('development-secret-must-not-be-used-production'),
  MAX_UPLOAD_MB: z.coerce.number().positive().max(25).default(10),
  DEMO_MODE: booleanString.default(true),
});

export type AppConfig = z.infer<typeof configSchema>;

export function loadConfig(): AppConfig {
  const config = configSchema.parse(process.env);
  if (config.NODE_ENV === 'production' && (!config.DATABASE_URL || config.DEMO_MODE)) {
    throw new Error('Produção exige DATABASE_URL e DEMO_MODE=false.');
  }
  return config;
}

