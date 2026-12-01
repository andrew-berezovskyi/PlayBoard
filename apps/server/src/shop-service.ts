import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { pool } from './database';
import { config } from './config';
import { sendMail } from './mail';
import {
  deliveryCityRef,
  paidOrder,
  readPaymentCallback,
  sandboxCheckout,
  sandboxEnabled,
  sandboxPaid,
  searchCities,
  warehouses,
} from './shop-providers';
import { type Product } from '../../../packages/shared/src/shop-catalog';
import {
  normalizePhone,
  recipientPattern,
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
      .max(100),
    cityRef: deliveryCityRef,
    branchRef: z.union([z.uuid(), z.string().regex(/^\d{1,5}$/)]),
    branchPage: z.number().int().min(1).max(200),
    recipientName: z
      .string()
      .trim()
      .max(100)
      .transform((value) => value.replace(/\s+/g, ' '))
      .pipe(z.string().regex(recipientPattern)),
    recipientPhone: z.string().max(30).transform(normalizePhone).pipe(z.string()),
  })
  .strict();

const columns =
  'id, items, city, branch, branch_label, subtotal, shipping, status, payment_status, paid_at, created_at';
export const liqPayCallbackPath = '/api/shop/payment/callback';
const pageNumber = z.coerce.number().int().min(1).max(200).default(1);
async function markPaid(id: string) {
  await pool.query(
    "UPDATE shop_orders SET payment_status='verified', paid_at=now(), updated_at=now() WHERE id=$1 AND payment_status='pending'",
    [id],
  );
}
async function syncPending(userId: string) {
  if (!sandboxEnabled()) return;
  const { rows } = await pool.query<ShopOrder>(
    `WITH due AS (
      SELECT id FROM shop_orders WHERE user_id=$1 AND payment_status='pending' AND status<>'cancelled'
        AND (payment_checked_at IS NULL OR payment_checked_at < now() - interval '1 minute')
      ORDER BY payment_checked_at NULLS FIRST, created_at DESC LIMIT 3 FOR UPDATE SKIP LOCKED
    ) UPDATE shop_orders SET payment_checked_at=now()
      WHERE id IN (SELECT id FROM due) RETURNING ${columns}`,
    [userId],
  );
  await Promise.allSettled(
    rows.map(async (order) => {
      if (await sandboxPaid(order)) await markPaid(order.id);
    }),
  );
}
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
  app.get('/api/shop/cities', async (request) => {
    const { q, page } = z
      .object({
        q: z
          .string()
          .trim()
          .min(2)
          .max(80)
          .regex(/^[\p{L}\p{M}\d .’ʼ'-]+$/u),
        page: pageNumber,
      })
      .parse(request.query);
    return searchCities(q, page);
  });
  app.get('/api/shop/pickup/:city', async (request) => {
    const { city } = z.object({ city: deliveryCityRef }).parse(request.params);
    const { page } = z.object({ page: pageNumber }).parse(request.query);
    return warehouses(city, page);
  });

  app.register(async (provider) => {
    provider.addContentTypeParser(
      'application/x-www-form-urlencoded',
      { parseAs: 'string' },
      (_request, body, done) => done(null, body),
    );
    provider.post(liqPayCallbackPath, async (request, reply) => {
      const event = readPaymentCallback(request.body);
      if (!event?.order_id) return reply.code(400).send({ error: 'INVALID_PAYMENT' });
      const {
        rows: [order],
      } = await pool.query<ShopOrder>(
        `SELECT ${columns} FROM shop_orders WHERE id=$1 AND payment_status='pending'`,
        [event.order_id],
      );
      if (order && paidOrder(event, order)) await markPaid(order.id);
      return { ok: true };
    });
  });

  app.post('/api/shop/payment/checkout', async (request, reply) => {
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
    if (!sandboxEnabled() || order.payment_status !== 'pending' || order.status === 'cancelled')
      return reply.code(409).send({ error: 'PAYMENT_UNAVAILABLE' });
    if (await sandboxPaid(order)) {
      await markPaid(order.id);
      return { payment: null };
    }
    return { payment: sandboxCheckout(order) };
  });

  app.get('/api/shop/orders', async (request, reply) => {
    const user = await actor(request);
    if (!user) return reply.code(401).send({ error: 'UNAUTHORIZED' });
    await syncPending(user.id);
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
      const existing = await pool.query<ShopOrder>(
        `SELECT ${columns} FROM shop_orders WHERE user_id=$1 AND request_id=$2`,
        [user.id, input.requestId],
      );
      const previous = existing.rows[0];
      const destination = previous ? null : await warehouses(input.cityRef, input.branchPage);
      const point = destination?.points.find((entry) => entry.ref === input.branchRef);
      if (
        !previous &&
        (!point ||
          !destination?.cityLabel ||
          new Set(input.items.map((item) => item.id)).size !== input.items.length)
      )
        return reply.code(400).send({ error: 'INVALID_REQUEST' });
      // Parameterized SQL reads the same source used by PHP. Historical orders keep snapshots.
      const { rows: products } = previous
        ? { rows: [] as Product[] }
        : await pool.query<Product>(
            'SELECT id, name, price FROM shop_products WHERE active AND id=ANY($1::text[])',
            [input.items.map((item) => item.id)],
          );
      const items =
        previous?.items ??
        input.items.map(({ id, quantity }) => {
          const product = products.find((entry) => entry.id === id);
          return product ? { id, quantity, name: product.name, price: product.price } : null;
        });
      if (items.some((item) => !item)) return reply.code(400).send({ error: 'INVALID_REQUEST' });
      const subtotal = items.reduce(
        (sum, item) => sum + (item ? item.price * item.quantity : 0),
        0,
      );
      if (!Number.isSafeInteger(subtotal) || subtotal > 100000000)
        return reply.code(400).send({ error: 'ORDER_TOTAL_LIMIT' });
      const order =
        previous ??
        (
          await pool.query<ShopOrder>(
            `INSERT INTO shop_orders(user_id,request_id,items,city,branch,subtotal,shipping,
          payment_status,city_ref,branch_ref,branch_label,recipient_name,recipient_phone)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
          ON CONFLICT(user_id,request_id) DO UPDATE SET request_id=EXCLUDED.request_id
          RETURNING ${columns}`,
            [
              user.id,
              input.requestId,
              JSON.stringify(items),
              destination?.cityLabel,
              point?.number,
              subtotal,
              destination?.shipping,
              sandboxEnabled() ? 'pending' : 'none',
              input.cityRef,
              input.branchRef,
              point?.label,
              input.recipientName,
              input.recipientPhone,
            ],
          )
        ).rows[0];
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
          order.status !== 'cancelled' && order.payment_status === 'pending' && sandboxEnabled()
            ? sandboxCheckout(order)
            : null,
      };
    },
  );

  app.get('/api/shop/admin/orders', async (request, reply) => {
    const user = await actor(request);
    if (!user || !isAdmin(user)) return reply.code(403).send({ error: 'FORBIDDEN' });
    const { rows } = await pool.query<ShopOrder>(
      `SELECT ${columns}, recipient_name, recipient_phone FROM shop_orders ORDER BY created_at DESC LIMIT 100`,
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
