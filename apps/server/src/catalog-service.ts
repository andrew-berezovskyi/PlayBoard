import type { FastifyInstance } from 'fastify';
import { catalogSchema, type Product } from '../../../packages/shared/src/shop-catalog';
import { config } from './config';

// Only this fixed loopback upstream is reachable; clients cannot choose a proxy target.
export async function fetchCatalog(): Promise<Product[]> {
  const response = await fetch('http://127.0.0.1:3002/api/shop/catalog', {
    signal: AbortSignal.timeout(6000),
    redirect: 'error',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json'))
    throw new Error('Catalog service unavailable');
  const text = await response.text();
  if (text.length > 1048576) throw new Error('Catalog response exceeds limit');
  return catalogSchema.parse(JSON.parse(text)).products;
}

export function registerCatalog(app: FastifyInstance) {
  let cached: { products: Product[]; until: number } | undefined;
  let pending: Promise<Product[]> | undefined;
  app.get(
    '/api/shop/catalog',
    {
      config: { rateLimit: { max: 60, timeWindow: '1 minute', groupId: 'public-catalog' } },
    },
    async (_request, reply) => {
      try {
        if (!cached || cached.until < Date.now()) {
          pending ??= fetchCatalog().finally(() => {
            pending = undefined;
          });
          cached = { products: await pending, until: Date.now() + 30000 };
        }
        reply.header('Cache-Control', 'public, max-age=30');
        return { products: cached.products };
      } catch {
        app.log.warn('Catalog upstream unavailable');
        return reply.code(503).send({ error: 'CATALOG_UNAVAILABLE' });
      }
    },
  );
  // Production readiness includes the real PHP/SQL path, without a browser cache.
  if (config.NODE_ENV === 'production')
    app.addHook('onReady', async () => {
      await fetchCatalog();
    });
}
