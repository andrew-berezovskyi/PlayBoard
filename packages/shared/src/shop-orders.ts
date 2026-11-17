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
export type ShopOrder = {
  payment_status: 'none' | 'pending' | 'verified';
  id: string;
  status: ShopStatus;
  items: { id: string; quantity: number; price: number; name: { uk: string; en: string } }[];
  subtotal: number;
  shipping: number;
  city: keyof typeof pickupPoints;
  branch: number;
  created_at: string;
};
