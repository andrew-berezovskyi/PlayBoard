import { expect, test } from '@playwright/test';

test('orders update payment automatically and administrators can navigate and filter', async ({
  page,
}) => {
  test.setTimeout(90000);
  let paid = false;
  let handled = false;
  const id = '0596a234-0000-4000-8000-000000000000';
  await page.addInitScript(() => localStorage.setItem('plyvra-language', 'uk'));
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/me')
      return route.fulfill({
        json: {
          user: {
            id: 'orders-user',
            email: 'orders@example.test',
            username: 'orders',
            emailVerified: true,
          },
        },
      });
    if (path === '/api/shop/admin/status') {
      handled = true;
      return route.fulfill({ json: { ok: true } });
    }
    const order = {
      id,
      status: handled ? 'processing' : 'received',
      payment_status: paid ? 'verified' : 'pending',
      city: 'Одеса',
      branch: 7,
      branch_label: 'Відділення № 7',
      subtotal: 1990,
      shipping: 95,
      recipient_name: 'Іван Петренко',
      recipient_phone: '+380671234567',
      items: [
        {
          id: 'classic',
          quantity: 1,
          price: 1990,
          name: { uk: 'Шахи Playboard Classic', en: 'Playboard Classic Chess' },
        },
      ],
      created_at: '2026-11-17T12:00:00Z',
    };
    if (path === '/api/shop/orders') {
      const ownOrder = { ...order, recipient_name: undefined, recipient_phone: undefined };
      return route.fulfill({ json: { orders: [ownOrder], admin: true } });
    }
    if (path === '/api/shop/admin/orders') return route.fulfill({ json: { orders: [order] } });
    return route.fulfill({ json: { ok: true } });
  });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/shop/orders');
  await expect(page.getByText('Очікує оплати', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Перевірити тестову оплату' })).toHaveCount(0);
  paid = true;
  await expect(page.getByText('Оплачено через LiqPay', { exact: true })).toBeVisible({
    timeout: 18000,
  });
  await expect(page.getByRole('button', { name: 'Оплатити через LiqPay' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Керувати замовленнями', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Керування замовленнями', exact: true }),
  ).toBeVisible();
  await page.getByText('Дані отримувача', { exact: true }).click();
  await expect(page.getByText('Іван Петренко · +380671234567')).toBeVisible();
  await page.getByRole('button', { name: 'Взяти в обробку', exact: true }).click();
  await expect(page.locator('.shop-status')).toHaveText('В обробці');
  await page.getByLabel('Статус', { exact: true }).selectOption('completed');
  await expect(page.getByText('Замовлень не знайдено.')).toBeVisible();
  await page.getByLabel('Статус', { exact: true }).selectOption('');
  await page.getByLabel('Номер замовлення', { exact: true }).fill('missing');
  await expect(page.getByText('Замовлень не знайдено.')).toBeVisible();
  await page.getByLabel('Номер замовлення', { exact: true }).fill('PB-0596');
  await expect(page.locator('.shop-order-entry')).toHaveCount(1);
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({ path: '.local/orders-' + width + '.png', fullPage: true });
    const links = await page.locator('.shop-order-nav .button').evaluateAll((nodes) =>
      nodes.map((node) => {
        const box = node.getBoundingClientRect();
        return { x: box.x, y: box.y, right: box.right, bottom: box.bottom };
      }),
    );
    const [a, b] = links;
    expect(b.x >= a.right + 8 || b.y >= a.bottom + 8).toBe(true);
  }
  await page.getByRole('link', { name: 'Мої замовлення', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Мої замовлення', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'До магазину', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Магазин Playboard' })).toBeVisible();
  expect(errors).toEqual([]);
});
