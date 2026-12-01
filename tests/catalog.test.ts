import { spawn, type ChildProcess } from 'node:child_process';
import { afterAll, beforeAll, expect, it } from 'vitest';
import Fastify from 'fastify';
import rateLimit from '@fastify/rate-limit';
import { phpCommand } from '../scripts/php-runtime.mjs';
import { pool } from '../apps/server/src/database';
import { catalogSchema } from '../packages/shared/src/shop-catalog';
import { fetchCatalog, registerCatalog } from '../apps/server/src/catalog-service';

let php: ChildProcess;
let failure = '';
beforeAll(async () => {
  const command = phpCommand();
  php = spawn(
    command.binary,
    [
      ...command.args,
      '-S',
      '127.0.0.1:3002',
      '-t',
      'apps/catalog-api/public',
      'apps/catalog-api/public/index.php',
    ],
    {
      env: { ...process.env, NODE_ENV: 'test', CATALOG_DATABASE_URL: process.env.DATABASE_URL },
      windowsHide: true,
      stdio: ['ignore', 'ignore', 'pipe'],
    },
  );
  php.on('error', () => {
    failure = 'Install PHP with pdo_pgsql or set PHP_BIN';
  });
  php.stderr?.on('data', (chunk) => {
    if (String(chunk).includes('Failed to listen')) failure = 'Catalog test port 3002 is occupied';
  });
  let ready = false;
  for (let attempt = 0; attempt < 50 && !failure; attempt++) {
    try {
      const response = await fetch('http://127.0.0.1:3002/api/shop/catalog', {
        signal: AbortSignal.timeout(1000),
      });
      if (response.ok) {
        ready = true;
        break;
      }
    } catch {
      /* Await startup. */
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (!ready) throw new Error(failure || 'PHP catalog could not read the test database');
});

afterAll(async () => {
  php?.kill();
  await pool.end();
});

it('serves the real PostgreSQL catalog through PHP and the same-origin API', async () => {
  const products = await fetchCatalog();
  expect(products).toHaveLength(13);
  expect(products[0]).toMatchObject({ id: 'classic', price: 1990 });
  expect(catalogSchema.parse({ products }).products).toEqual(products);
  const serialized = JSON.stringify(products);
  for (const privateField of [
    'password',
    'DATABASE_URL',
    'recipient_phone',
    'user_id',
    'sort_order',
  ])
    expect(serialized).not.toContain(privateField);
  const app = Fastify();
  registerCatalog(app);
  try {
    const response = await app.inject('/api/shop/catalog');
    expect(response.statusCode).toBe(200);
    expect(response.json().products).toEqual(products);
  } finally {
    await app.close();
  }
});

it('reflects database changes and hides inactive products without changing frontend code', async () => {
  try {
    await pool.query("UPDATE shop_products SET price=2090 WHERE id='classic'");
    expect((await fetchCatalog()).find((product) => product.id === 'classic')?.price).toBe(2090);
    await pool.query("UPDATE shop_products SET active=false WHERE id='classic'");
    expect((await fetchCatalog()).some((product) => product.id === 'classic')).toBe(false);
  } finally {
    await pool.query("UPDATE shop_products SET price=1990,active=true WHERE id='classic'");
  }
});

it('keeps a bounded public-catalog budget separate from the general API budget', async () => {
  const app = Fastify();
  await app.register(rateLimit, { max: 1, timeWindow: '1 minute' });
  app.get('/ordinary', async () => ({ ok: true }));
  registerCatalog(app);
  try {
    expect((await app.inject('/ordinary')).statusCode).toBe(200);
    expect((await app.inject('/ordinary')).statusCode).toBe(429);
    for (let i = 0; i < 60; i++)
      expect((await app.inject('/api/shop/catalog')).statusCode).toBe(200);
    expect((await app.inject('/api/shop/catalog')).statusCode).toBe(429);
  } finally {
    await app.close();
  }
});

it('rejects writes and source-file requests without exposing PHP or database details', async () => {
  for (const method of ['POST', 'PUT', 'DELETE']) {
    const response = await fetch('http://127.0.0.1:3002/api/shop/catalog', { method });
    expect(response.status).toBe(405);
    expect(response.headers.get('x-powered-by')).toBeNull();
  }
  const response = await fetch('http://127.0.0.1:3002/index.php');
  expect(response.status).toBe(404);
  expect(await response.json()).toEqual({ error: 'NOT_FOUND' });
});
