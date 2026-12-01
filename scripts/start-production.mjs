import { spawn } from 'node:child_process';
import { setTimeout } from 'node:timers';
import { setTimeout as delay } from 'node:timers/promises';
import { catalogEnvironment } from './php-runtime.mjs';

const children = new Set();
let stopping = false;
let failed = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) child.kill('SIGTERM');
  const timer = setTimeout(() => {
    for (const child of children) child.kill('SIGKILL');
    process.exit(code);
  }, 10000);
  timer.unref();
}
function launch(binary, args, env = process.env) {
  const child = spawn(binary, args, { env, stdio: 'inherit' });
  children.add(child);
  child.on('error', () => {
    failed = true;
    console.error('Application subprocess failed to start');
    stop(1);
  });
  child.on('exit', () => {
    children.delete(child);
    if (!stopping) {
      failed = true;
      stop(1);
    }
  });
  return child;
}
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => stop());

// Fail before starting any service if the isolated read-only credential is absent.
const catalogEnv = catalogEnvironment(process.env.NODE_ENV === 'production');
const migration = spawn(process.execPath, ['dist/scripts/migrate.js'], { stdio: 'inherit' });
children.add(migration);
const migrated = await new Promise((resolve) => {
  migration.on('exit', resolve);
  migration.on('error', () => resolve(1));
});
children.delete(migration);
if (stopping) process.exit(process.exitCode || 0);
if (migrated !== 0) throw new Error('Database migration failed');
launch(
  'frankenphp',
  ['run', '--config', 'apps/catalog-api/Caddyfile', '--adapter', 'caddyfile'],
  catalogEnv,
);
let ready = false;
for (let attempt = 0; attempt < 40 && !failed; attempt++) {
  try {
    const response = await globalThis.fetch('http://127.0.0.1:3002/api/shop/catalog', {
      signal: globalThis.AbortSignal.timeout(1000),
    });
    if (response.ok) {
      ready = true;
      break;
    }
  } catch {
    /* PHP starts before the public listener. */
  }
  await delay(250);
}
if (!ready) {
  console.error('Catalog readiness check failed');
  stop(1);
} else if (!stopping) launch(process.execPath, ['dist/server/index.js']);
