import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
import { lessons } from '../../packages/shared/src/lessons';

test('bookmarks persist across sessions, remove correctly, and the brand replaces Home navigation', async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  await new Promise((resolve) => setTimeout(resolve, 61000));
  await page.addInitScript(() => {
    localStorage.setItem('plyvra-language', 'en');
    if (!localStorage.getItem('playboard-compact-sidebar'))
      localStorage.setItem('playboard-compact-sidebar', '0');
  });
  const username = `saved_ui_${Date.now()}`;
  await page.goto('/register');
  await page.locator('input[name=privacyAccepted]').check();
  await page.getByLabel('Email address', { exact: true }).fill(`${username}@example.test`);
  await page.getByLabel('Username', { exact: true }).fill(username);
  await page.getByLabel('Password', { exact: true }).fill('Local bookmark browser passphrase!');
  const registered = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/auth/register') && response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  expect((await registered).status()).toBe(201);
  await expect(page).toHaveURL(/account/);
  const headers = { origin: 'http://localhost:5173', 'x-plyvra-client': 'web' };
  const created = await page.request.post('/api/chess/matches', {
    headers,
    data: { mode: 'bot', side: 'w', difficulty: 'beginner', timeControl: 'none' },
  });
  expect(created.ok()).toBe(true);
  const match = (await created.json()).match;
  const ended = await page.request.post(`/api/chess/matches/${match.id}/actions`, {
    headers,
    data: { actionId: randomUUID(), expectedVersion: match.version, action: { type: 'resign' } },
  });
  expect(ended.ok()).toBe(true);
  await page.goto('/account?tab=games');
  const row = page
    .locator('.profile-history tr')
    .filter({ has: page.locator(`a[href='/play/chess/${match.id}']`) });
  await row.getByRole('button', { name: 'Save game', exact: true }).click();
  await expect(row.getByRole('button', { name: 'Remove from saved', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.goto('/account?tab=saved');
  await expect(page.locator('.profile-saved tbody tr')).toHaveCount(1);
  await page.getByRole('button', { name: 'Collapse sidebar', exact: true }).click();
  await expect(page.locator('.app-shell')).toHaveClass(/is-compact/);
  await page.reload();
  await expect(page.locator('.app-shell')).toHaveClass(/is-compact/);
  await expect(page.locator('.sidebar nav a[href="/"]')).toHaveCount(0);
  await expect(page.locator('.sidebar-brand')).toHaveAttribute('href', '/');
  await page.getByRole('button', { name: 'Expand sidebar', exact: true }).click();
  const phone = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    storageState: await page.context().storageState(),
  });
  try {
    const other = await phone.newPage();
    await other.goto('http://localhost:5173/account?tab=saved');
    await expect(other.locator('.profile-saved tbody tr')).toHaveCount(1);
    await other.locator('.home-history-scroll').evaluate((node) => {
      node.scrollLeft = node.scrollWidth;
    });
    await other.getByRole('button', { name: 'Remove from saved', exact: true }).tap();
    await expect(other.locator('.profile-saved tbody tr')).toHaveCount(0);
    await expect(
      other.getByText('Your collection starts with a memorable game', { exact: true }),
    ).toBeVisible();
  } finally {
    await phone.close();
  }
  await page.reload();
  await expect(page.locator('.profile-saved tbody tr')).toHaveCount(0);
  expect((await page.request.get(`/api/chess/matches/${match.id}`)).ok()).toBe(true);
  await page.locator('.sidebar-brand').click();
  await expect(page).toHaveURL('http://localhost:5173/');
  await expect(page.locator('.home-hub')).toBeVisible();
});

test('Play, profile tabs, charts and compact sidebar adapt to phones and desktops', async ({
  page,
}) => {
  test.setTimeout(240000);
  const user = {
    id: 'fixture-profile',
    username: 'profile_player',
    email: 'profile@example.test',
    emailVerified: true,
    createdAt: '2026-10-01',
  };
  const m = {
    id: '11111111-1111-4111-8111-111111111111',
    game: 'chess',
    status: 'finished',
    created_at: '2026-10-02T12:00:00Z',
    updated_at: '2026-10-02T12:00:00Z',
    time_control: '10+0',
    difficulty: 'intermediate',
    ranked: false,
    bot: true,
    your_side: 'w',
    opponent: null,
    move_count: 24,
    result: { winner: 'first', reason: 'checkmate' },
    saved: true,
  };
  const profile = {
    username: user.username,
    displayName: 'Alex Morgan',
    bio: 'A little strategy, every day.',
    avatar: 'navy',
    createdAt: '2026-10-01',
    stats: { games: 12, wins: 7, draws: 2, losses: 3 },
    xp: 425,
    level: 3,
    streak: 4,
    bestStreak: 8,
    today: '2026-10-22',
    friendCount: 1,
    seasonPoints: 425,
    league: 'bronze',
    activity: ['2026-10-21', '2026-10-22'],
    ratings: [{ pool: 'chess:rapid', rating: 1250, deviation: 80, games: 12 }],
    ratingHistory: [
      {
        match_id: m.id,
        pool: 'chess:rapid',
        before_rating: 1200,
        after_rating: 1250,
        created_at: m.created_at,
      },
    ],
    achievements: [{ code: 'first_win' }],
    lessons: [{ lesson: 'chess-pawn' }],
    history: [
      {
        match_id: m.id,
        game: 'chess',
        score: 1,
        bot: true,
        rated: false,
        created_at: m.created_at,
      },
    ],
  };
  const failures: string[] = [];
  page.on('pageerror', (error) => failures.push(error.message));
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    const lesson = lessons.find((item) => path === `/api/learn/${item.id}`);
    return route.fulfill({
      json: path.endsWith('/auth/me')
        ? { user }
        : path.startsWith('/api/platform/profile')
          ? { profile }
          : path.endsWith('/platform/saved')
            ? { matches: [m], limit: 10 }
            : path.endsWith('/platform/recent')
              ? {
                  matches: [
                    m,
                    {
                      ...m,
                      id: '22222222-2222-4222-8222-222222222222',
                      game: 'checkers',
                      status: 'active',
                      saved: false,
                      result: null,
                    },
                  ],
                }
              : path.endsWith('/platform/friends')
                ? {
                    friends: [
                      {
                        username: 'friend_player',
                        name: 'Jamie Brooks',
                        status: 'accepted',
                      },
                    ],
                  }
                : path.endsWith('/platform/notifications')
                  ? { notifications: [] }
                  : path.endsWith('/daily')
                    ? { lesson: 'chess-pawn' }
                    : path.endsWith('/learn')
                      ? { lessons: lessons.map((item) => ({ ...item, completed: false })) }
                      : lesson
                        ? { lesson }
                        : { ok: true },
    });
  });
  for (const lang of ['en', 'uk'])
    for (const theme of ['dark', 'light']) {
      await page.addInitScript(
        ({ lang, theme }) => {
          localStorage.setItem('plyvra-language', lang);
          localStorage.setItem('plyvra-theme', theme);
          localStorage.setItem('playboard-compact-sidebar', '0');
        },
        { lang, theme },
      );
      for (const width of [320, 390, 768, 1024, 1440, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto('/account');
        await expect(page.locator('.profile-rating-card')).toHaveCount(3);
        await expect(page.locator('.rating-sparkline')).toHaveCount(1);
        for (const tab of ['overview', 'games', 'saved', 'stats', 'friends', 'awards']) {
          await page.locator(`#profile-tab-${tab}`).click();
          await expect(page.locator(`#profile-tab-${tab}`)).toHaveAttribute(
            'aria-selected',
            'true',
          );
          await expect(page.locator('#profile-panel')).toHaveAttribute(
            'aria-labelledby',
            `profile-tab-${tab}`,
          );
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            `${lang} ${theme} ${width} ${tab}`,
          ).toBe(true);
        }
        await page.locator('#profile-tab-overview').click();
        await page.evaluate(() => {
          window.scrollTo(0, 0);
        });
        if ((width === 390 || width === 1440) && lang === 'en')
          await page.screenshot({
            path: `.local/profile-final-${theme}-${width}.png`,
            fullPage: true,
          });
        if (width === 390 || width === 1440) {
          const result = await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
            .analyze();
          expect(
            result.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
          ).toEqual([]);
        }
        if (width === 1440) {
          await page.locator('.sidebar-toggle').click();
          await expect(page.locator('.app-shell')).toHaveClass(/is-compact/);
          await expect(page.locator('.sidebar nav a')).toHaveCount(5);
          expect(
            (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations,
          ).toEqual([]);
          await page.locator('.sidebar-toggle').click();
        }
        await page.goto('/games');
        await expect(page.locator('.play-mode-link')).toHaveCount(6);
        for (const [index, game] of ['chess', 'checkers', 'wayline'].entries()) {
          await page.locator('.play-game-picker button').nth(index).click();
          await expect(page.locator('.mode-online')).toHaveAttribute(
            'href',
            `/games/${game}?mode=online`,
          );
          await expect(page.locator('.mode-bots')).toHaveAttribute(
            'href',
            `/games/${game}?mode=bot`,
          );
          await expect(page.locator('.mode-coach')).toHaveAttribute(
            'href',
            `/learn/${game}/course`,
          );
          await expect(page.locator('.mode-friend')).toHaveAttribute(
            'href',
            `/games/${game}?mode=private`,
          );
          const box = await page.locator('.play-board-preview .position-grid').boundingBox();
          expect(Math.abs(box!.width - box!.height)).toBeLessThan(2);
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          ).toBe(true);
        }
        await page
          .locator('.play-game-picker')
          .getByRole('button', { name: 'Texas Hold’em', exact: true })
          .click();
        await expect(page).toHaveURL(/\/games$/);
        await expect(page.locator('.play-mode-link')).toHaveCount(3);
        await expect(page.locator('.mode-friend')).toHaveAttribute('href', '/games/poker');
        await expect(page.locator('.mode-coach')).toHaveAttribute('href', '/learn/poker');
        await expect(page.locator('.play-board-preview .poker-preview')).toBeVisible();
        await page.locator('.play-game-picker button').first().click();
        if ((width === 390 || width === 1440) && lang === 'en')
          await page.screenshot({
            path: `.local/play-final-${theme}-${width}.png`,
            fullPage: true,
          });
        if (width === 390) {
          await page.locator('.mobile-menu').click();
          await expect(page.locator('.sidebar-brand')).toBeVisible();
          await expect(page.locator('.sidebar nav a[href="/"]')).toHaveCount(0);
          await page.keyboard.press('Escape');
          await expect(page.locator('.mobile-menu')).toBeFocused();
          expect(
            (
              await new AxeBuilder({ page })
                .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
                .analyze()
            ).violations,
          ).toEqual([]);
        }
      }
    }
  profile.displayName = 'A player with a deliberately long display name';
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/account');
  await expect(page.getByRole('heading', { name: profile.displayName, exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(failures).toEqual([]);
});

test('guest saved-game links offer registration without exposing a private collection', async ({
  page,
}) => {
  await page.goto('/account?tab=saved');
  await expect(page.getByRole('heading', { name: 'Гостьовий профіль', exact: true })).toBeVisible();
  await expect(page.getByRole('tab')).toHaveCount(0);
  await expect(
    page.getByRole('main').getByRole('link', { name: 'Створити акаунт', exact: true }),
  ).toBeVisible();
});
