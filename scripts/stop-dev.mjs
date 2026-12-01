import { spawnSync } from 'node:child_process';
import process from 'node:process';

if (process.platform === 'win32') {
  const stop = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'scripts/stop-dev.ps1'], { stdio: 'inherit' });
  if (stop.error) throw stop.error;
  process.exitCode = stop.status ?? 1;
}
