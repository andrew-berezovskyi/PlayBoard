import { spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';

const image = process.env.CONTAINER_IMAGE || 'playboard:ci';
const name = 'playboard-catalog-smoke';
// Isolated local/CI database only. Never import dotenv or provider credentials here.
const host = process.platform === 'win32' ? 'host.docker.internal' : '127.0.0.1';
const database = `postgresql://postgres:local-development-only@${host}:54329/plyvra`;
function docker(args, required = true) {
  const result = spawnSync('docker', args, { encoding: 'utf8', windowsHide: true });
  if (required && (result.error || result.status !== 0))
    throw new Error(result.stderr || 'Docker command failed');
  return result.stdout.trim();
}
let started = false;
try {
  docker([
    'run',
    '--rm',
    '--detach',
    '--cap-drop',
    'ALL',
    '--security-opt',
    'no-new-privileges=true',
    '--name',
    name,
    ...(process.platform === 'win32'
      ? ['--publish', '127.0.0.1:10081:10000']
      : ['--network', 'host']),
    '--env',
    'NODE_ENV=development',
    '--env',
    `DATABASE_URL=${database}`,
    '--env',
    `CATALOG_DATABASE_URL=${database}`,
    image,
  ]);
  started = true;
  const base = process.platform === 'win32' ? 'http://127.0.0.1:10081' : 'http://127.0.0.1:10000';
  let ready = false;
  let lastStatus = 'not connected';
  for (let i = 0; i < 240; i++) {
    try {
      const response = await globalThis.fetch(base + '/api/health', {
        signal: globalThis.AbortSignal.timeout(1000),
      });
      lastStatus = String(response.status);
      if (response.ok) {
        ready = true;
        break;
      }
    } catch {
      /* Await startup. */
    }
    await delay(250);
  }
  assert(ready, `Container did not start (${lastStatus})`);
  const catalog = await globalThis.fetch(base + '/api/shop/catalog');
  assert.equal(catalog.status, 200);
  assert.equal((await catalog.json()).products.length, 13);
  assert.equal(
    (await globalThis.fetch(base + '/shop', { headers: { Accept: 'text/html' } })).status,
    200,
  );
  for (const path of ['/.env', '/apps/catalog-api/public/index.php', '/api/not-found'])
    assert.equal((await globalThis.fetch(base + path)).status, 404);
  assert.equal(docker(['exec', name, 'id', '-u']), '10001');
  console.log(
    'Container verified: Node + PHP + PostgreSQL catalog, public shop, protected files, UID 10001.',
  );
} catch (error) {
  if (started) console.error(docker(['logs', '--tail', '30', name], false));
  throw error;
} finally {
  if (started) docker(['stop', '--time', '10', name], false);
}
