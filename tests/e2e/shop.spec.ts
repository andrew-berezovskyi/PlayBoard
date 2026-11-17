import { expect, test } from '@playwright/test';

test('Vue shop filters and sorts products, persists quantities and validates demo checkout', async ({
  page,
}) => {
  await page.route('**/api/**', (route) =>
    route.fulfill({ status: 503, json: { error: 'TEST_OFFLINE' } }),
  );
  await page.addInitScript(() => localStorage.setItem('plyvra-language', 'uk'));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  await page.getByRole('link', { name: 'Магазин', exact: true }).click();
  await expect(page).toHaveURL(/\/shop$/);
  await expect(page.locator('.shop-product')).toHaveCount(12);
  const images = page.locator('.shop-product img');
  await images.evaluateAll((nodes) =>
    Promise.all(
      nodes.map(async (node) => {
        const image = node as HTMLImageElement;
        image.loading = 'eager';
        await image.decode();
      }),
    ),
  );
  const cart = page.locator('.shop-cart-trigger');
  await cart.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Кошик порожній')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(cart).toBeFocused();

  await page.getByLabel('Категорія').selectOption('sets');
  await expect(page.locator('.shop-product')).toHaveCount(4);
  await page.getByLabel('Сортування').selectOption('up');
  await expect(page.locator('.shop-product').first()).toContainText('Дорожні магнітні шахи');
  await page.getByRole('searchbox').fill('Classic');
  await expect(page.locator('.shop-product')).toHaveCount(1);
  await page.getByRole('button', { name: 'Додати', exact: true }).click();
  await expect(page.getByRole('button', { name: '✓ Додано', exact: true })).toBeVisible();
  await expect(cart).toContainText('1');
  await page.reload();
  await expect(cart).toContainText('1');
  await cart.click();
  await dialog.getByRole('button', { name: /Збільшити кількість/ }).click();
  await expect(cart).toContainText('2');
  await expect(dialog.locator('.shop-total')).toContainText(/3\s*980/);
  await dialog.getByRole('button', { name: /Зменшити кількість/ }).click();
  await expect(dialog.locator('.shop-total')).toContainText(/1\s*990/);
  await dialog.getByRole('button', { name: /Видалити/ }).click();
  await expect(dialog.getByText('Кошик порожній')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('searchbox').fill('missing-product');
  await expect(page.getByRole('heading', { name: 'Нічого не знайдено' })).toBeVisible();
  await page.getByRole('button', { name: 'Скинути фільтри' }).click();
  await expect(page.locator('.shop-product')).toHaveCount(12);
  if (process.env.SHOP_SCREENSHOT) await page.screenshot({ path: process.env.SHOP_SCREENSHOT });

  await page.setViewportSize({ width: 320, height: 760 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.locator('.shop-product').first().getByRole('button').click();
  await cart.click();
  await dialog.getByRole('button', { name: 'Оформити замовлення' }).click();
  const pay = dialog.getByRole('button', { name: 'Підтвердити замовлення' });
  await pay.click();
  await expect(dialog.getByLabel('Ім’я отримувача')).toBeFocused();
  await dialog.getByLabel('Ім’я отримувача').fill('Тестовий покупець');
  await dialog.getByLabel('Місто').selectOption('Lviv');
  await dialog.getByLabel('Відділення').selectOption('2');
  await dialog.getByLabel('Місто').selectOption('Kyiv');
  await expect(dialog.getByLabel('Відділення')).toHaveValue('');
  await dialog.getByLabel('Відділення').selectOption('7');
  await expect(dialog.locator('.shop-total').last()).toContainText(/2\s*070/);
  expect(await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  await pay.click();
  await expect(dialog.getByText(/^PB-[0-9A-F]{8}$/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Повернутися в каталог' }).click();
  await expect(cart).toContainText('0');
  await page.reload();
  await expect(cart).toContainText('0');
});
