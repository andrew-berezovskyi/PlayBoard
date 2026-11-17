import { createHash } from 'node:crypto';
import { z } from 'zod';
import { config } from './config';
import { pickupPoints, type ShopOrder } from '../../../packages/shared/src/shop-orders';

export function sandboxEnabled() {
  return (
    /^sandbox_[\w-]+$/.test(config.LIQPAY_PUBLIC_KEY) &&
    /^sandbox_[\w-]+$/.test(config.LIQPAY_PRIVATE_KEY)
  );
}
export function signSandbox(payload: Record<string, unknown>) {
  if (!sandboxEnabled()) throw new Error('Sandbox is not configured');
  const data = Buffer.from(
    JSON.stringify({
      ...payload,
      public_key: config.LIQPAY_PUBLIC_KEY,
      version: 7,
      sandbox: 1,
    }),
  ).toString('base64');
  const signature = createHash('sha3-256')
    .update(config.LIQPAY_PRIVATE_KEY + data + config.LIQPAY_PRIVATE_KEY)
    .digest('base64');
  return { data, signature };
}
export function sandboxCheckout(order: ShopOrder) {
  return signSandbox({
    action: 'pay',
    order_id: order.id,
    currency: 'UAH',
    amount: order.subtotal + order.shipping,
    description: 'Playboard ' + order.id.slice(0, 8),
    result_url: config.WEB_ORIGIN + '/shop/orders',
  });
}
export async function sandboxPaid(order: ShopOrder) {
  const response = await fetch('https://www.liqpay.ua/api/request', {
    method: 'POST',
    body: new URLSearchParams(signSandbox({ action: 'status', order_id: order.id })),
    signal: AbortSignal.timeout(7000),
  });
  if (!response.ok) throw new Error('Payment status unavailable');
  const result = z
    .object({
      status: z.string(),
      order_id: z.string().optional(),
      currency: z.string().optional(),
      amount: z.union([z.string(), z.number()]).optional(),
      public_key: z.string().optional(),
    })
    .parse(await response.json());
  return (
    result.status === 'sandbox' &&
    result.public_key === config.LIQPAY_PUBLIC_KEY &&
    result.order_id === order.id &&
    result.currency === 'UAH' &&
    Number(result.amount) === order.subtotal + order.shipping
  );
}

type Pickup = { number: number; label: string };
const cache = new Map<keyof typeof pickupPoints, { until: number; data: Pickup[] }>();
const warehouse = z.object({
  Number: z.coerce.number().int().positive(),
  Description: z.string().max(300),
});
export async function warehouses(city: keyof typeof pickupPoints) {
  const point = pickupPoints[city];
  if (!config.NOVA_POSHTA_API_KEY)
    return {
      connected: false,
      points: point.branches.map((number) => ({ number, label: '№ ' + number })),
    };
  const cached = cache.get(city);
  if (cached && cached.until > Date.now()) return { connected: true, points: cached.data };
  const response = await fetch('https://api.novaposhta.ua/v2.0/json/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      apiKey: config.NOVA_POSHTA_API_KEY,
      modelName: 'AddressGeneral',
      calledMethod: 'getWarehouses',
      methodProperties: { CityName: point.name.uk, Limit: '100', Page: '1' },
    }),
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw new Error('Pickup points unavailable');
  const body = z
    .object({ success: z.literal(true), data: z.array(z.unknown()).max(100) })
    .parse(await response.json());
  const points = new Map<number, Pickup>();
  for (const raw of body.data) {
    const row = warehouse.safeParse(raw);
    if (row.success)
      points.set(row.data.Number, { number: row.data.Number, label: row.data.Description });
  }
  const data = [...points.values()].sort((a, b) => a.number - b.number);
  cache.set(city, { until: Date.now() + 300000, data });
  return { connected: true, points: data };
}
