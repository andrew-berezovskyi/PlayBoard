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
    const tableCode = new URL(friend.url()).pathname.split('/').at(-1);
    const history = await friend.request.get('/api/platform/recent');
    expect(history.ok()).toBe(true);
    expect((await history.json()).matches).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: tableCode, game: 'poker', move_count: 1 }),
      ]),
    );
    await friend.goto('/games/poker');
    await friend.getByRole('button', { name: 'Повернутися до столу' }).click();
    await expect(friend.getByRole('button', { name: 'Наступна роздача' })).toBeVisible();
    await friend.getByRole('button', { name: 'Здатися', exact: true }).click();
    await friend.getByRole('button', { name: 'Продовжити гру', exact: true }).click();
    await friend.getByRole('button', { name: 'Здатися', exact: true }).click();
    await friend.getByRole('button', { name: 'Здатися', exact: true }).click();
    await expect(friend.getByText('Ти здався(-лася). Стіл завершено.')).toBeVisible();
    await expect(host.getByText('Суперник здався. Ти виграв(-ла).')).toBeVisible({
      timeout: 10000,
    });
    await expect(friend.getByRole('button', { name: 'Наступна роздача' })).toHaveCount(0);
    await friend.reload();
    await expect(friend.getByText('Ти здався(-лася). Стіл завершено.')).toBeVisible();
    const completed = await friend.request.get('/api/platform/recent');
    expect((await completed.json()).matches).toEqual(expect.arrayContaining([
      expect.objectContaining({id:tableCode,status:'finished',result:{reason:'resign',winner:'first'}}),
    ]));
  } finally {
    await Promise.all([desktop.close(), phone.close()]);
  }
});
