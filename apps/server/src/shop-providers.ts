import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { config } from './config';
import {
  pickupPoints,
  standardShipping,
  type DeliveryCity,
  type DeliveryPage,
  type ShopOrder,
} from '../../../packages/shared/src/shop-orders';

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
  return { data, signature: signData(data) };
}
function signData(data: string) {
  return createHash('sha3-256')
    .update(config.LIQPAY_PRIVATE_KEY + data + config.LIQPAY_PRIVATE_KEY)
    .digest('base64');
}
export function sandboxCheckout(order: ShopOrder) {
  return signSandbox({
    action: 'pay',
    order_id: order.id,
    currency: 'UAH',
    amount: order.subtotal + order.shipping,
    description: 'Playboard ' + order.id.slice(0, 8),
    result_url: config.WEB_ORIGIN + '/shop/orders',
    server_url: config.WEB_ORIGIN + '/api/shop/payment/callback',
  });
}
export async function sandboxPaid(order: ShopOrder) {
  const response = await fetch('https://www.liqpay.ua/api/request', {
    method: 'POST',
    body: new URLSearchParams(signSandbox({ action: 'status', order_id: order.id })),
    signal: AbortSignal.timeout(7000),
  });
  if (!response.ok) throw new Error('Payment status unavailable');
  return paidOrder(parsePayment(await response.json()), order);
}

const paymentResult = z.object({
  status: z.string(),
  order_id: z.uuid().optional(),
  currency: z.string().optional(),
  amount: z.union([z.string(), z.number()]).optional(),
  public_key: z.string().optional(),
});
function parsePayment(value: unknown) {
  return paymentResult.safeParse(value).data;
}
export function paidOrder(result: ReturnType<typeof parsePayment>, order: ShopOrder) {
  return (
    result?.status === 'sandbox' &&
    (!result.public_key || result.public_key === config.LIQPAY_PUBLIC_KEY) &&
    result.order_id === order.id &&
    result.currency === 'UAH' &&
    Number(result.amount) === order.subtotal + order.shipping
  );
}
export function readPaymentCallback(body: unknown) {
  if (!sandboxEnabled() || typeof body !== 'string') return;
  const fields = new URLSearchParams(body);
  const data = fields.get('data') ?? '';
  const provided = Buffer.from(fields.get('signature') ?? '', 'utf8');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return;
  const expected = Buffer.from(signData(data), 'utf8');
  if (provided.length !== expected.length || !timingSafeEqual(expected, provided)) return;
  try {
    const result = parsePayment(JSON.parse(Buffer.from(data, 'base64').toString()));
    if (result?.public_key === config.LIQPAY_PUBLIC_KEY) return result;
  } catch {
    return;
  }
}

const cities = z.object({
  Ref: z.uuid(),
  Description: z.string().min(1).max(160),
  SettlementTypeDescription: z.string().max(80).optional(),
  AreaDescription: z.string().max(120).optional(),
});
const warehouse = z.object({
  Ref: z.uuid(),
  Number: z.coerce.number().int().positive(),
  Description: z.string().min(1).max(350),
  CityDescription: z.string().min(1).max(160),
});
const localities = Object.entries(pickupPoints);
export const deliveryCityRef = z.union([z.uuid(), z.enum(['Kyiv', 'Lviv', 'Dnipro'])]);
const pageSize = 50;
const pointCache = new Map<string, { until: number; data: DeliveryPage }>();

async function nova(method: string, methodProperties: Record<string, string>) {
  const response = await fetch('https://api.novaposhta.ua/v2.0/json/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      apiKey: config.NOVA_POSHTA_API_KEY,
      modelName: 'AddressGeneral',
      calledMethod: method,
      methodProperties,
    }),
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw new Error('Delivery directory unavailable');
  return z
    .object({
      success: z.literal(true),
      data: z.array(z.unknown()),
    })
    .parse(await response.json()).data;
}

export async function searchCities(
  query: string,
  page: number,
): Promise<{ cities: DeliveryCity[]; more: boolean }> {
  if (!config.NOVA_POSHTA_API_KEY) {
    const term = query.toLowerCase();
    return {
      cities:
        page > 1
          ? []
          : localities
              .filter(([, city]) =>
                Object.values(city.name).some((name) => name.toLowerCase().includes(term)),
              )
              .map(([ref, city]) => ({ ref, label: city.name.uk, shipping: city.shipping })),
      more: false,
    };
  }
  const rows = await nova('getCities', {
    FindByString: query,
    Limit: String(pageSize),
    Page: String(page),
  });
  return {
    cities: rows.flatMap((raw) => {
      const parsed = cities.safeParse(raw);
      if (!parsed.success) return [];
      const { Ref, Description, SettlementTypeDescription, AreaDescription } = parsed.data;
      return [
        {
          ref: Ref,
          label: Description,
          region: [SettlementTypeDescription, AreaDescription].filter(Boolean).join(' · '),
          shipping: Description === 'Київ' ? 80 : standardShipping,
        },
      ];
    }),
    more: rows.length === pageSize,
  };
}

export async function warehouses(
  ref: z.infer<typeof deliveryCityRef>,
  page = 1,
): Promise<DeliveryPage> {
  const legacy = localities.find(([key]) => key === ref)?.[1];
  if (!config.NOVA_POSHTA_API_KEY) {
    return {
      cityLabel: legacy?.name.uk ?? '',
      shipping: legacy?.shipping ?? standardShipping,
      points: (page === 1 ? (legacy?.branches ?? []) : []).map((number) => ({
        ref: String(number),
        number,
        label: '№ ' + number,
      })),
      more: false,
    };
  }
  const key = ref + ':' + page;
  const cached = pointCache.get(key);
  if (cached && cached.until > Date.now()) return cached.data;
  const rows = await nova('getWarehouses', {
    ...(legacy ? { CityName: legacy.name.uk } : { CityRef: ref }),
    Limit: String(pageSize),
    Page: String(page),
  });
  const records = rows.flatMap((raw) => {
    const parsed = warehouse.safeParse(raw);
    return parsed.success ? [parsed.data] : [];
  });
  const cityLabel = records[0]?.CityDescription ?? legacy?.name.uk ?? '';
  const data = {
    cityLabel,
    shipping: cityLabel === 'Київ' ? 80 : standardShipping,
    points: records.map((row) => ({ ref: row.Ref, number: row.Number, label: row.Description })),
    more: rows.length === pageSize,
  };
  if (pointCache.size >= 80) pointCache.delete(pointCache.keys().next().value!);
  pointCache.set(key, { until: Date.now() + 300000, data });
  return data;
}
