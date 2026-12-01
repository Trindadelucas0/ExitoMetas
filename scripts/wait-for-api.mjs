import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';

const healthUrl = process.env.API_HEALTH_URL ?? `http://127.0.0.1:${process.env.PORT ?? '3333'}/health`;
const timeoutMs = 30_000;
const retryDelayMs = 250;
const startedAt = Date.now();

process.stdout.write('Aguardando a API ficar pronta...\n');

while (Date.now() - startedAt < timeoutMs) {
  try {
    const response = await globalThis.fetch(healthUrl);
    if (response.ok) {
      process.stdout.write('API pronta. Iniciando Portal e TV.\n');
      process.exit(0);
    }
  } catch {
    // A API ainda está inicializando; uma nova tentativa será feita em seguida.
  }

  await delay(retryDelayMs);
}

process.stderr.write(`A API não respondeu em ${healthUrl} após ${timeoutMs / 1000} segundos.\n`);
process.exit(1);
