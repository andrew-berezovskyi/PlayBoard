import { randomUUID } from 'node:crypto';
import Fastify from 'fastify';
import { expect, it } from 'vitest';
import { pool } from '../apps/server/src/database';
import { registerShop } from '../apps/server/src/shop-service';
import { config } from '../apps/server/src/config';
import { signSandbox } from '../apps/server/src/shop-providers';

it('prices orders on the server, isolates shoppers and enforces audited admin transitions', async () => {
  const app = Fastify();
  const old = config.SHOP_ADMIN_EMAILS;
  const oldPublic = config.LIQPAY_PUBLIC_KEY;
  const oldPrivate = config.LIQPAY_PRIVATE_KEY;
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
      cityRef: 'Kyiv',
      branchRef: '7',
      branchPage: 1,
      recipientName: 'Іван Петренко',
      recipientPhone: '+380671234567',
    };
    // Never trust browser-supplied prices; only canonical database prices are accepted.
    expect(
      (
        await app.inject({
          method: 'POST',
          url,
          headers: headers(0),
          payload: { ...payload, items: [{ id: 'classic', quantity: 2, price: 1 }] },
        })
      ).statusCode,
    ).toBeGreaterThanOrEqual(400);
    const create = () => app.inject({ method: 'POST', url, headers: headers(0), payload });
    const [first, repeat] = await Promise.all([create(), create()]);
    expect(first.statusCode).toBe(200);
    const order = first.json().order;
    expect(order).toMatchObject({ subtotal: 3980, shipping: 80, status: 'received' });
    expect(repeat.json().order.id).toBe(order.id);
    expect(
      (
        await pool.query('SELECT recipient_name, recipient_phone FROM shop_orders WHERE id=$1', [
          order.id,
        ])
      ).rows[0],
    ).toEqual({
      recipient_name: 'Іван Петренко',
      recipient_phone: '+380671234567',
    });
    expect((await app.inject({ url, headers: headers(0) })).json().orders[0]).not.toHaveProperty(
      'recipient_phone',
    );
    for (const changes of [
      { recipientPhone: '123' },
      { recipientName: 'One' },
      { branchRef: '99' },
    ]) {
      expect(
        (
          await app.inject({
            method: 'POST',
            url,
            headers: headers(0),
            payload: { ...payload, requestId: randomUUID(), ...changes },
          })
        ).statusCode,
      ).toBeGreaterThanOrEqual(400);
    }
    config.LIQPAY_PUBLIC_KEY = 'sandbox_fixture_public';
    config.LIQPAY_PRIVATE_KEY = 'sandbox_fixture_private';
    await pool.query(
      "UPDATE shop_orders SET payment_status='pending',payment_checked_at=now() WHERE id=$1",
      [order.id],
    );
    const paid = { status: 'sandbox', order_id: order.id, currency: 'UAH', amount: 4060 };
    const callback = async (event: Record<string, unknown>, bad = false) => {
      const signed = signSandbox(event);
      return app.inject({
        method: 'POST',
        url: '/api/shop/payment/callback',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        payload: new URLSearchParams({
          ...signed,
          ...(bad ? { signature: 'forged' } : {}),
        }).toString(),
      });
    };
    expect((await callback(paid, true)).statusCode).toBe(400);
    await callback({ ...paid, amount: 1 });
    expect(
      (await pool.query('SELECT payment_status FROM shop_orders WHERE id=$1', [order.id])).rows[0]
        .payment_status,
    ).toBe('pending');
    expect((await callback(paid)).statusCode).toBe(200);
    expect((await callback(paid)).statusCode).toBe(200);
    expect((await app.inject({ url, headers: headers(0) })).json().orders[0]).toMatchObject({
      payment_status: 'verified',
    });
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/api/shop/payment/checkout',
          headers: headers(1),
          payload: { id: order.id },
        })
      ).statusCode,
    ).toBe(404);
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
    config.LIQPAY_PUBLIC_KEY = oldPublic;
    config.LIQPAY_PRIVATE_KEY = oldPrivate;
    await app.close();
    await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [ids]);
    await pool.end();
  }
});
