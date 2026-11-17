import { expect, test } from '@playwright/test';

test('two browsers join a private poker table and finish a hand on mobile', async ({ browser }) => {
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const phone = await browser.newContext({ viewport: { width: 320, height: 740 }, hasTouch: true });
  try {
    const host = await desktop.newPage();
    const friend = await phone.newPage();
    await host.goto('/poker');
    await host.getByRole('button', { name: 'Створити приватний стіл' }).click();
    await expect(host.getByText('Очікуємо друга')).toBeVisible();
    await friend.goto(await host.getByLabel('Посилання для друга').inputValue());
    await friend.getByRole('button', { name: 'Приєднатися' }).click();
    await expect(host.locator('.poker-card.card-back')).toHaveCount(2, { timeout: 10000 });
    await expect(friend.locator('.poker-card.card-back')).toHaveCount(2);
    expect(await friend.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    await host.getByRole('button', { name: /Зрівняти/ }).click();
    await friend.getByRole('button', { name: 'Чек', exact: true }).click({ timeout: 10000 });
    await expect(friend.locator('.poker-board .poker-card')).toHaveCount(3);
    await friend.getByRole('button', { name: 'Підняти', exact: true }).click();
    await host.getByRole('button', { name: 'Скинути', exact: true }).click({ timeout: 10000 });
    await expect(friend.getByText('Ти виграв(-ла) роздачу')).toBeVisible({ timeout: 10000 });
    await expect(friend.locator('.poker-card.card-back')).toHaveCount(2);
    await friend.reload();
    await expect(friend.getByRole('button', { name: 'Наступна роздача' })).toBeVisible();
  } finally {
    await Promise.all([desktop.close(), phone.close()]);
  }
});
