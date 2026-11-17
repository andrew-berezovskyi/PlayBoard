import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { lessons } from '../../packages/shared/src/lessons';

// Browser files share a loopback IP; let the previous suite's request window
// expire without weakening the application's production rate limits.
test.beforeAll(async () => {
  test.setTimeout(70000);
  await new Promise((resolve) => setTimeout(resolve, 61000));
});

test('Home preserves game and time selection, routes correctly and starts all three bots', async ({
  page,
}) => {
  test.setTimeout(120000);
  // This scenario exercises guest matches and history. Authentication is covered
  // by platform.spec.ts, so repeated navigations can reuse the guest result.
  await page.route('**/api/auth/me', (route) => route.fulfill({ json: { user: null } }));
  const failures: string[] = [];
  page.on('pageerror', (error) => failures.push(error.message));
  await page.goto('/');
  await expect(page.locator('.home-history .empty-state')).toBeVisible();
  await expect(page).toHaveTitle('Playboard · Головна');
  await page.locator('.language-button').click();
  await expect(page).toHaveTitle('Playboard · Home');
  await expect(
    page.locator('.sidebar').getByRole('link', { name: 'Playboard', exact: true }),
  ).toHaveAttribute('href', '/');
  for (const [game, name] of [
    ['chess', 'Chess'],
    ['checkers', 'Checkers'],
    ['wayline', 'Wayline'],
  ]) {
    await page.locator('.home-game-switch').getByRole('button', { name, exact: true }).click();
    await page.getByRole('button', { name: '5 min', exact: true }).click();
    await expect(page.locator('.home-lesson .button')).toHaveAttribute(
      'href',
      new RegExp(`/learn/${game}/`),
    );
    await expect(page.locator('.home-puzzle .button')).toHaveAttribute(
      'href',
      new RegExp(`/learn/${game}/`),
    );
    await page.getByRole('link', { name: 'Start game', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/games/${game}\\?mode=online&time=5%2B0`));
    await expect(
      page.getByRole('button', { name: 'Find an opponent', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('combobox', { name: 'Time control' })).toContainText('5+0');
    await page.goto('/');
    await expect(
      page.locator('.home-game-switch').getByRole('button', { name, exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: '5 min', exact: true }).click();
    await page
      .locator('.home-shortcuts')
      .getByRole('link', { name: 'Play a friend', exact: true })
      .click();
    await expect(
      page.getByRole('button', { name: 'Invite a friend', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('combobox', { name: 'Time control' })).toContainText('5+0');
    await page.goto('/');
    await page.getByRole('button', { name: '5 min', exact: true }).click();
    await page.locator('.home-bot').getByRole('button', { name: 'Play bots', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/play/${game}/`));
    const id = page.url().split('/').at(-1)!;
    const response = await page.request.get(
      `/api/${game === 'chess' ? 'chess' : 'board'}/matches/${id}`,
    );
    expect(response.ok()).toBe(true);
    expect((await response.json()).match.timeControl).toBe('5+0');
    await page.goto('/');
    const row = page
      .locator('.home-history-table tr')
      .filter({ has: page.locator(`a[href='/play/${game}/${id}']`) });
    await expect(row).toContainText(name);
    await expect(row.getByRole('link', { name: 'Continue', exact: true })).toBeVisible();
  }
  const daily = await page.locator('.home-daily .button').getAttribute('href');
  expect(daily).toMatch(/^\/learn\/\w+\/[^?]+\?daily=1$/);
  await page.locator('.home-daily .button').click();
  await expect(page.locator('.lesson-workspace')).toBeVisible();
  expect(failures).toEqual([]);
});

test('Home layout works for guests and signed-in players in both languages and themes', async ({
  page,
}) => {
  test.setTimeout(180000);
  let signed = false;
  const username = 'home_layout';
  const user = {
    id: 'local-home-layout',
    username,
    email: 'home@example.test',
    emailVerified: true,
    createdAt: '2026-10-01',
  };
  const profile = {
    username,
    displayName: 'A player with a deliberately long display name',
    avatar: 'navy',
    stats: { games: 12, wins: 7, draws: 2, losses: 3 },
    xp: 425,
    level: 3,
    streak: 4,
    lessons: [{ lesson: 'chess-pawn' }],
    ratings: [{ pool: 'chess:rapid', rating: 1250 }],
  };
  const recent = {
    id: 'local-preview-match',
    game: 'chess',
    status: 'finished',
    time_control: '10+0',
    difficulty: 'intermediate',
    ranked: false,
    bot: true,
    your_side: 'w',
    opponent: null,
    move_count: 25,
    result: { winner: 'first', reason: 'checkmate' },
    created_at: '2026-10-01T12:00:00Z',
    updated_at: '2026-10-01T13:00:00Z',
  };
  const failures: string[] = [];
  page.on('pageerror', (error) => failures.push(error.message));
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    const lesson = lessons.find((item) => path === `/api/learn/${item.id}`);
    return route.fulfill({
      json: lesson
        ? { lesson }
        : path.endsWith('/auth/me')
          ? { user: signed ? user : null }
          : path.endsWith('/platform/profile')
            ? { profile }
            : path.endsWith('/platform/friends')
              ? {
                  friends: [
                    {
                      username: 'another_player',
                      name: 'A friend with a long display name',
                      status: 'accepted',
                    },
                  ],
                }
              : path.endsWith('/platform/notifications')
                ? { notifications: [] }
                : path.endsWith('/platform/recent')
                  ? { matches: signed ? [recent] : [] }
                  : path.endsWith('/daily')
                    ? { lesson: 'chess-mate' }
                    : path.endsWith('/learn')
                      ? { lessons: lessons.map((item) => ({ ...item, completed: false })) }
                      : { ok: true },
    });
  });
  for (signed of [false, true])
    for (const lang of ['uk', 'en'])
      for (const theme of ['dark', 'light']) {
        await page.addInitScript(
          ({ lang, theme }) => {
            localStorage.setItem('plyvra-language', lang);
            localStorage.setItem('plyvra-theme', theme);
          },
          { lang, theme },
        );
        for (const width of [320, 390, 768, 1024, 1440, 1920]) {
          await page.setViewportSize({ width, height: 900 });
          await page.goto('/');
          await expect(page.locator('.home-daily .position-preview')).toBeVisible();
          await expect(page.locator('.home-feature')).toHaveCount(3);
          if (signed) {
            await expect(page.locator('.home-history-table tbody tr')).toHaveCount(1);
            await expect(page.locator('.home-stats')).toBeVisible();
          }
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            `${signed} ${lang} ${theme} ${width}`,
          ).toBe(true);
          for (const board of await page.locator('.position-grid').all()) {
            const box = await board.boundingBox();
            expect(Math.abs(box!.width - box!.height)).toBeLessThan(2);
          }
          const collisions = await page.locator('.home-feature-copy').evaluateAll((nodes) =>
            nodes.some((node) => {
              const title = node.querySelector('h2')!.getBoundingClientRect(),
                button = node.querySelector('.button')!.getBoundingClientRect();
              return title.bottom > button.top;
            }),
          );
          expect(collisions).toBe(false);
          if (
            signed &&
            lang === 'en' &&
            ((width === 1440 && theme === 'dark') || (width === 390 && theme === 'light'))
          ) {
            await page.evaluate(() => document.fonts.ready);
            await page.screenshot({
              path: `.local/home-final-${width}-${theme}.png`,
              fullPage: true,
            });
          }
        }
        const axe = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze();
        expect(
          axe.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
        ).toEqual([]);
      }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  expect(
    parseFloat(
      await page
        .locator('.home-game-switch button')
        .first()
        .evaluate((node) => getComputedStyle(node).transitionDuration),
    ),
  ).toBeLessThan(0.001);
  expect(failures).toEqual([]);
});

test('Home recovers from a failed section without disabling working actions', async ({ page }) => {
  let failing = true;
  await page.route('**/api/platform/recent', (route) =>
    route.fulfill({
      status: failing ? 503 : 200,
      json: failing ? { error: 'SERVICE_UNAVAILABLE' } : { matches: [] },
    }),
  );
  await page.goto('/');
  await expect(page.locator('.home-error')).toBeVisible();
  await expect(page.locator('.home-daily .position-preview')).toBeVisible();
  await expect(page.locator('.home-start')).toBeEnabled();
  failing = false;
  await page.locator('.home-error').getByRole('button').click();
  await expect(page.locator('.home-error')).toHaveCount(0);
  await expect(page.locator('.home-history .empty-state')).toBeVisible();
});
