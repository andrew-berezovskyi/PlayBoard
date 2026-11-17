import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { pool } from './database';
import { config } from './config';
import { products } from '../../../packages/shared/src/shop-catalog';
import {
  pickupPoints,
  shopStatuses,
  transitions,
  type ShopOrder,
} from '../../../packages/shared/src/shop-orders';

const createOrder = z
  .object({
    requestId: z.uuid(),
    items: z
      .array(
        z.object({ id: z.string().max(30), quantity: z.number().int().min(1).max(99) }).strict(),
      )
      .min(1)
      .max(products.length),
    city: z.enum(['Kyiv', 'Lviv', 'Dnipro']),
    branch: z.number().int().positive(),
  })
  .strict();

const columns = 'id, items, city, branch, subtotal, shipping, status, created_at';
type Actor = { id: string; email: string; emailVerified: boolean };
const isAdmin = (user: Actor) =>
  user.emailVerified &&
  config.SHOP_ADMIN_EMAILS.split(',').some(
    (email) => email.trim().toLowerCase() === user.email.toLowerCase(),
  );

export function registerShop(
  app: FastifyInstance,
  actor: (request: FastifyRequest) => Promise<Actor | null>,
) {
  app.get('/api/shop/orders', async (request, reply) => {
    const user = await actor(request);
    if (!user) return reply.code(401).send({ error: 'UNAUTHORIZED' });
    const { rows } = await pool.query<ShopOrder>(
      `SELECT ${columns} FROM shop_orders WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50`,
      [user.id],
    );
    return { orders: rows, admin: isAdmin(user) };
  });

  app.post(
    '/api/shop/orders',
    { config: { rateLimit: { max: 8, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const user = await actor(request);
      if (!user) return reply.code(401).send({ error: 'UNAUTHORIZED' });
      const input = createOrder.parse(request.body);
      const point = pickupPoints[input.city];
      if (
        !point.branches.includes(input.branch) ||
        new Set(input.items.map((item) => item.id)).size !== input.items.length
      )
        return reply.code(400).send({ error: 'INVALID_REQUEST' });
      const items = input.items.map(({ id, quantity }) => {
        const product = products.find((entry) => entry.id === id);
        return product ? { id, quantity, name: product.name, price: product.price } : null;
      });
      if (items.some((item) => !item)) return reply.code(400).send({ error: 'INVALID_REQUEST' });
      const subtotal = items.reduce(
        (sum, item) => sum + (item ? item.price * item.quantity : 0),
        0,
      );
      const { rows } = await pool.query<ShopOrder>(
        `INSERT INTO shop_orders(user_id, request_id, items, city, branch, subtotal, shipping)
       VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(user_id,request_id)
       DO UPDATE SET request_id=EXCLUDED.request_id RETURNING ${columns}`,
        [
          user.id,
          input.requestId,
          JSON.stringify(items),
          input.city,
          input.branch,
          subtotal,
          point.shipping,
        ],
      );
      return { order: rows[0] };
    },
  );

  app.get('/api/shop/admin/orders', async (request, reply) => {
    const user = await actor(request);
    if (!user || !isAdmin(user)) return reply.code(403).send({ error: 'FORBIDDEN' });
    const { rows } = await pool.query<ShopOrder>(
      `SELECT ${columns} FROM shop_orders ORDER BY created_at DESC LIMIT 100`,
    );
    return { orders: rows };
  });

  app.post('/api/shop/admin/status', async (request, reply) => {
    const user = await actor(request);
    if (!user || !isAdmin(user)) return reply.code(403).send({ error: 'FORBIDDEN' });
    const input = z
      .object({ id: z.uuid(), before: z.enum(shopStatuses), status: z.enum(shopStatuses) })
      .strict()
      .parse(request.body);
    if (!transitions[input.before].includes(input.status))
      return reply.code(409).send({ error: 'ORDER_STATUS_CONFLICT' });
    const { rowCount } = await pool.query(
      `WITH changed AS (
         UPDATE shop_orders SET status=$3, updated_at=now() WHERE id=$1 AND status=$2 RETURNING id
       ) INSERT INTO shop_order_events(order_id,actor_id,before_status,after_status)
       SELECT id,$4,$2,$3 FROM changed`,
      [input.id, input.before, input.status, user.id],
    );
    if (!rowCount) return reply.code(409).send({ error: 'ORDER_STATUS_CONFLICT' });
    return { ok: true };
  });
}
