import { randomUUID } from 'node:crypto';
import Fastify from 'fastify';
import { expect, it } from 'vitest';
import { pool } from '../apps/server/src/database';
import { registerShop } from '../apps/server/src/shop-service';
import { config } from '../apps/server/src/config';

it('prices orders on the server, isolates shoppers and enforces audited admin transitions', async () => {
  const app = Fastify();
  const old = config.SHOP_ADMIN_EMAILS;
  const ids: string[] = [randomUUID(), randomUUID(), randomUUID()];
  const emails = ids.map((id) => id + '@example.test');
  config.SHOP_ADMIN_EMAILS = emails[2];
  try {
    for (const [index, id] of ids.entries())
      await pool.query(
        'INSERT INTO users(id,email,username,password_hash,email_verified) VALUES($1,$2,$3,$4,true)',
        [id, emails[index], id.replaceAll('-', '').slice(0, 22), 'integration-test'],
      );
    registerShop(app, async (request) => {
      const index = ids.indexOf(String(request.headers['x-test-user']));
      return index < 0 ? null : { id: ids[index], email: emails[index], emailVerified: true };
    });
    const headers = (index: number) => ({ 'x-test-user': ids[index] });
    const url = '/api/shop/orders';
    expect((await app.inject(url)).statusCode).toBe(401);
    const payload = {
      requestId: randomUUID(),
      items: [{ id: 'classic', quantity: 2 }],
      city: 'Kyiv',
      branch: 7,
    };
    const create = () => app.inject({ method: 'POST', url, headers: headers(0), payload });
    const [first, repeat] = await Promise.all([create(), create()]);
    expect(first.statusCode).toBe(200);
    const order = first.json().order;
    expect(order).toMatchObject({ subtotal: 3980, shipping: 80, status: 'received' });
    expect(repeat.json().order.id).toBe(order.id);
    expect((await app.inject({ url, headers: headers(1) })).json().orders).toEqual([]);
    const update = (index: number, before: string, status: string) =>
      app.inject({
        method: 'POST',
        url: '/api/shop/admin/status',
        headers: headers(index),
        payload: { id: order.id, before, status },
      });
    expect((await update(1, 'received', 'processing')).statusCode).toBe(403);
    expect((await update(2, 'received', 'completed')).statusCode).toBe(409);
    expect((await update(2, 'received', 'processing')).statusCode).toBe(200);
    expect((await update(2, 'received', 'cancelled')).statusCode).toBe(409);
    expect((await app.inject({ url, headers: headers(0) })).json().orders[0].status).toBe(
      'processing',
    );
    expect(
      (
        await pool.query(
          'SELECT before_status, after_status FROM shop_order_events WHERE order_id=$1',
          [order.id],
        )
      ).rows,
    ).toEqual([{ before_status: 'received', after_status: 'processing' }]);
  } finally {
    config.SHOP_ADMIN_EMAILS = old;
    await app.close();
    await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [ids]);
    await pool.end();
  }
});
