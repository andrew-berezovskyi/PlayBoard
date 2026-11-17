import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { pool } from './database';
import { config } from './config';
import { sendMail } from './mail';
import { sandboxCheckout, sandboxEnabled, sandboxPaid, warehouses } from './shop-providers';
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

const columns = 'id, items, city, branch, subtotal, shipping, status, payment_status, created_at';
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
  app.get('/api/shop/pickup/:city', async (request) =>
    warehouses(z.enum(['Kyiv', 'Lviv', 'Dnipro']).parse((request.params as { city: string }).city)),
  );

  app.post(
    '/api/shop/payment/status',
    { config: { rateLimit: { max: 8, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const user = await actor(request);
      if (!user) return reply.code(401).send({ error: 'UNAUTHORIZED' });
      const { id } = z.object({ id: z.uuid() }).strict().parse(request.body);
      const {
        rows: [order],
      } = await pool.query<ShopOrder>(
        `SELECT ${columns} FROM shop_orders WHERE id=$1 AND user_id=$2`,
        [id, user.id],
      );
      if (!order) return reply.code(404).send({ error: 'NOT_FOUND' });
      if (order.payment_status === 'pending' && sandboxEnabled() && (await sandboxPaid(order))) {
        await pool.query(
          "UPDATE shop_orders SET payment_status='verified' WHERE id=$1 AND payment_status='pending'",
          [id],
        );
        return { status: 'verified' };
      }
      return { status: order.payment_status };
    },
  );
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
        !(await warehouses(input.city)).points.some((entry) => entry.number === input.branch) ||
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
        `INSERT INTO shop_orders(user_id, request_id, items, city, branch, subtotal, shipping, payment_status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(user_id,request_id)
       DO UPDATE SET request_id=EXCLUDED.request_id RETURNING ${columns}`,
        [
          user.id,
          input.requestId,
          JSON.stringify(items),
          input.city,
          input.branch,
          subtotal,
          point.shipping,
          sandboxEnabled() ? 'pending' : 'none',
        ],
      );
      const order = rows[0];
      if (user.emailVerified) {
        const claim = await pool.query(
          'UPDATE shop_orders SET receipt_claimed_at=now() WHERE id=$1 AND receipt_claimed_at IS NULL',
          [order.id],
        );
        if (claim.rowCount) {
          const number = 'PB-' + order.id.slice(0, 8).toUpperCase();
          const lines = order.items.map(
            (item) => `${item.name.uk} × ${item.quantity} · ${item.price * item.quantity} грн`,
          );
          try {
            await sendMail(
              user.email,
              'Playboard · Замовлення ' + number,
              [
                'Підтвердження замовлення / Order confirmation',
                number,
                ...lines,
                `Доставка / Shipping: ${order.shipping} грн`,
                `Разом / Total: ${order.subtotal + order.shipping} грн`,
                'Навчальне замовлення. / Practice order.',
                config.WEB_ORIGIN + '/shop/orders',
              ].join('\n'),
            );
          } catch {
            await pool.query('UPDATE shop_orders SET receipt_claimed_at=NULL WHERE id=$1', [
              order.id,
            ]);
            request.log.warn('Order confirmation delivery failed');
          }
        }
      }
      return {
        order,
        payment:
          order.payment_status === 'pending' && sandboxEnabled() ? sandboxCheckout(order) : null,
      };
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
