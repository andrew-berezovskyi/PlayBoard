export const privacyVersion = '2026-11-17';
export const shopStatuses = ['received', 'processing', 'completed', 'cancelled'] as const;
export type ShopStatus = (typeof shopStatuses)[number];
export const transitions: Record<ShopStatus, readonly ShopStatus[]> = {
  received: ['processing', 'cancelled'],
  processing: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};
export const pickupPoints = {
  Kyiv: { name: { uk: 'Київ', en: 'Kyiv' }, branches: [1, 7, 15], shipping: 80 },
  Lviv: { name: { uk: 'Львів', en: 'Lviv' }, branches: [2, 5, 12], shipping: 95 },
  Dnipro: { name: { uk: 'Дніпро', en: 'Dnipro' }, branches: [3, 6, 9], shipping: 95 },
};
export const standardShipping = 95;
export type DeliveryCity = { ref: string; label: string; region?: string; shipping: number };
export type DeliveryPoint = { ref: string; number: number; label: string };
export type DeliveryPage = {
  cityLabel: string;
  points: DeliveryPoint[];
  more: boolean;
  shipping: number;
};
export const normalizePhone = (value: string) => {
  const digits = value.replace(/[+ ()-]/g, '');
  if (/^0\d{9}$/.test(digits)) return '+38' + digits;
  if (/^380\d{9}$/.test(digits)) return '+' + digits;
  return null;
};
export const recipientPattern =
  /^[\p{L}\p{M}]+(?:['’ʼ-][\p{L}\p{M}]+)*(?: [\p{L}\p{M}]+(?:['’ʼ-][\p{L}\p{M}]+)*){1,3}$/u;
export type ShopOrder = {
  payment_status: 'none' | 'pending' | 'verified';
  id: string;
  status: ShopStatus;
  items: { id: string; quantity: number; price: number; name: { uk: string; en: string } }[];
  subtotal: number;
  shipping: number;
  city: string;
  branch: number;
  branch_label: string | null;
  paid_at: string | null;
  created_at: string;
};
export type ManagedShopOrder = ShopOrder & {
  recipient_name: string | null;
  recipient_phone: string | null;
};
