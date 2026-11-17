import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import sharp from 'sharp';
import { pool } from '../../apps/server/src/database';
import { readdir, readFile } from 'node:fs/promises';
import { defaultPreferences } from '../../packages/shared/src/preferences';

test.afterAll(async () => {
  await pool.end();
});
test('verified player uploads photos, saves appearance and country, and recovers the account', async ({
  page,
}) => {
  test.setTimeout(150000);
  page.setDefaultTimeout(10000);
  await new Promise((r) => setTimeout(r, 61000));
  await page.addInitScript(() => localStorage.setItem('plyvra-language', 'en'));
  const username = 'personal_' + Date.now(),
    password = 'Local personal browser passphrase!',
    email = username + '@example.test';
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/register');
  await page.locator('input[name=privacyAccepted]').check();
  await page.getByLabel('Email address', { exact: true }).fill(email);
  await page.getByLabel('Username', { exact: true }).fill(username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  const registered = page.waitForResponse(
    (r) => r.url().endsWith('/api/auth/register') && r.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  expect((await registered).status()).toBe(201);
  await expect(page).toHaveURL(/account/);
  const headers = { origin: 'http://localhost:5173', 'x-plyvra-client': 'web' };
  async function mailToken(purpose: 'verify' | 'reset') {
    for (const name of (await readdir('.local/mail')).reverse()) {
      const data = JSON.parse(await readFile('.local/mail/' + name, 'utf8'));
      if (
        data.to === email &&
        data.text.includes(purpose === 'verify' ? '/verify-email#' : '/reset-password#')
      )
        return data.text.match(/#([a-f0-9]{64})/)[1] as string;
    }
    throw Error('Test account mail missing');
  }
  expect(
    (
      await page.request.post('/api/auth/verify-email', {
        headers,
        data: { token: await mailToken('verify') },
      })
    ).status(),
  ).toBe(200);
  await page.goto('/settings');
  const image = await sharp({
    create: { width: 400, height: 300, channels: 3, background: '#527b8b' },
  })
    .png()
    .toBuffer();
  await page
    .getByLabel('Profile photo', { exact: true })
    .setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: image });
  await expect(page.locator('.photo-editor img')).toHaveAttribute(
    'src',
    /\/api\/platform\/media\//,
  );
  await page.getByRole('combobox', { name: 'Country or region', exact: true }).click();
  await page.getByRole('option', { name: 'Ukraine', exact: true }).click();
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Changes saved.');
  await page.getByRole('button', { name: 'Board & pieces', exact: true }).click();
  await page.getByRole('button', { name: 'Forest', exact: true }).click();
  await page.getByLabel('Board coordinates', { exact: true }).uncheck();
  await page.getByRole('button', { name: 'Outline', exact: true }).click();
  await page.getByRole('combobox', { name: 'Move pieces', exact: true }).click();
  await page.getByRole('option', { name: 'Click squares', exact: true }).click();
  await page.getByRole('button', { name: 'Interface', exact: true }).click();
  await page.getByRole('button', { name: 'Aurora', exact: true }).click();
  await page.getByLabel('Glass surfaces', { exact: true }).check();
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Changes saved.');
  let profile = (await (await page.request.get('/api/platform/profile')).json()).profile;
  expect(profile.country).toBe('UA');
  expect(profile.settings.publicProfile).toBe(true);
  expect(profile.settings.preferences).toMatchObject({
    board: 'forest',
    background: 'aurora',
    glass: true,
    coordinates: false,
    moveInput: 'click',
    pieces: 'outline',
  });
  await page
    .getByLabel('Your own background', { exact: true })
    .setInputFiles({ name: 'background.png', mimeType: 'image/png', buffer: image });
  await expect(page.getByRole('button', { name: 'Your image', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Your image', exact: true }).click();
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Changes saved.');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-pref-background', 'custom');
  await expect(page.locator('html')).toHaveAttribute('data-pref-board', 'forest');
  await page.goto('/account');
  await expect(page.locator('.profile-portrait img')).toBeVisible();
  await expect(
    page.getByRole('heading', { level: 1 }).getByRole('img', { name: 'Ukraine', exact: true }),
  ).toBeVisible();
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Security', exact: true }).click();
  await expect(page.locator('.security-sessions li')).toHaveCount(1);
  await expect(
    page.getByRole('link', { name: 'Request a password-reset email', exact: true }),
  ).toHaveAttribute('href', '/forgot-password');
  const reset = await page.request.post('/api/auth/forgot-password', { headers, data: { email } });
  expect(reset.status()).toBe(200);
  const token = await mailToken('reset'),
    newPassword = 'New local recovery test passphrase!';
  expect(
    (
      await page.request.post('/api/auth/reset-password', {
        headers,
        data: { token, password: newPassword },
      })
    ).status(),
  ).toBe(200);
  expect((await page.request.get('/api/auth/me')).ok()).toBe(true);
  expect((await (await page.request.get('/api/auth/me')).json()).user).toBeNull();
  expect(
    (
      await page.request.post('/api/auth/reset-password', {
        headers,
        data: { token, password: newPassword },
      })
    ).status(),
  ).toBe(400);
  expect(
    (await page.request.post('/api/auth/login', { headers, data: { email, password } })).status(),
  ).toBe(401);
  expect(
    (
      await page.request.post('/api/auth/login', {
        headers,
        data: { email, password: newPassword },
      })
    ).status(),
  ).toBe(200);
  profile = (await (await page.request.get('/api/platform/profile')).json()).profile;
  expect(profile.country).toBe('UA');
  expect(profile.avatarUrl).toBeTruthy();
  expect(errors).toEqual([]);
});

test('appearance controls stay usable on phones in both languages, themes and glass modes', async ({
  page,
}) => {
  test.setTimeout(180000);
  const profile = {
    username: 'appearance_player',
    displayName: 'Alex Morgan',
    avatar: 'navy',
    bio: '',
    createdAt: '2026-10-01',
    country: 'UA',
    avatarUrl: null,
    backgroundUrl: null,
    settings: {
      publicProfile: true,
      showOnline: false,
      invitations: 'friends',
      timezone: 'Europe/Kyiv',
      preferences: defaultPreferences,
    },
  };
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({
      json: path.endsWith('/auth/me')
        ? {
            user: {
              id: 'appearance',
              username: profile.username,
              email: 'fixture@example.test',
              emailVerified: true,
            },
          }
        : path.endsWith('/platform/profile')
          ? { profile }
          : path.endsWith('/auth/sessions')
            ? { sessions: [] }
            : path.endsWith('/platform/notifications')
              ? { notifications: [] }
              : { ok: true },
    });
  });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (const lang of ['en', 'uk'])
    for (const theme of ['dark', 'light']) {
      await page.addInitScript(
        ({ lang, theme }) => {
          localStorage.setItem('plyvra-language', lang);
          localStorage.setItem('plyvra-theme', theme);
        },
        { lang, theme },
      );
      for (const width of [320, 390, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto('/settings');
        for (const section of ['profile', 'board', 'interface', 'security']) {
          const index = ['profile', 'board', 'interface', 'security'].indexOf(section);
          await page.locator('.settings-tabs button').nth(index).click();
          await expect(page.locator(`#settings-panel-${section}`)).toBeVisible();
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            `${lang}/${theme}/${width}/${section}`,
          ).toBe(true);
          if (section === 'board') {
            for (const i of [1, 2, 3, 4, 5, 0]) await page.locator('.board-choice').nth(i).click();
          }
          if (section === 'interface') {
            await page.locator('.scene-choice.scene-aurora').click();
            await page.locator('#settings-panel-interface input[type=checkbox]').first().check();
          }
          if (width === 390 || width === 1440) {
            const result = await new AxeBuilder({ page })
              .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
              .analyze();
            expect(
              result.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
              `${lang}/${theme}/${width}/${section}`,
            ).toEqual([]);
          }
          if (
            lang === 'en' &&
            theme === 'dark' &&
            (width === 390 || width === 1440) &&
            (section === 'board' || section === 'interface')
          )
            await page.screenshot({
              path: `.local/personal-${section}-${width}.png`,
              fullPage: true,
            });
        }
      }
    }
  expect(errors).toEqual([]);
});

test('profile overview limits history, expands on demand and renders the selected country', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('plyvra-language', 'en'));
  const profile = {
    username: 'preview_player',
    displayName: 'Alex Morgan',
    avatar: 'navy',
    country: 'UA',
    bio: '',
    createdAt: '2026-10-01',
    stats: { games: 8, wins: 5, draws: 1, losses: 2 },
    xp: 250,
    level: 2,
    streak: 2,
    bestStreak: 4,
    today: '2026-10-29',
    friendCount: 0,
    seasonPoints: 250,
    league: 'silver',
    activity: [],
    ratings: [],
    ratingHistory: [],
    achievements: [{ code: 'first_win' }],
    lessons: [],
    history: [],
  };
  const matches = Array.from({ length: 8 }, (_, i) => ({
    id: `11111111-1111-4111-8111-${String(i + 1).padStart(12, '0')}`,
    game: 'chess',
    status: 'finished',
    created_at: '2026-10-29T12:00:00Z',
    updated_at: '2026-10-29T12:00:00Z',
    time_control: '10+0',
    difficulty: 'intermediate',
    ranked: false,
    bot: true,
    your_side: 'w',
    opponent: 'Bot',
    move_count: 24,
    result: { winner: 'first', reason: 'checkmate' },
    saved: false,
  }));
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({
      json: path.endsWith('/auth/me')
        ? { user: { id: 'preview', username: profile.username, emailVerified: true } }
        : path.endsWith('/platform/profile')
          ? { profile }
          : path.endsWith('/platform/recent')
            ? { matches }
            : path.endsWith('/platform/saved')
              ? { matches: [], limit: 10 }
              : path.endsWith('/platform/friends')
                ? { friends: [] }
                : path.endsWith('/platform/notifications')
                  ? { notifications: [] }
                  : { ok: true },
    });
  });
  await page.goto('/account');
  await expect(page.locator('.profile-history tbody tr').first()).toBeVisible();
  expect(await page.locator('.profile-history tbody tr').count()).toBeGreaterThan(0);
  expect(await page.locator('.profile-history tbody tr').count()).toBeLessThanOrEqual(3);
  await expect(page.getByRole('img', { name: 'Ukraine', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Show more games', exact: true }).click();
  await expect(page.locator('.profile-history tbody tr')).toHaveCount(8);
  await page.getByRole('button', { name: 'Show fewer games', exact: true }).click();
  await expect.poll(()=>page.locator('.profile-history tbody tr').count()).toBeLessThanOrEqual(3);
  await expect.poll(()=>page.evaluate(()=>document.querySelector('.profile-history')!.getBoundingClientRect().bottom-document.querySelector('.profile-aside')!.getBoundingClientRect().bottom)).toBeLessThanOrEqual(40);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: '.local/profile-compact-history-1440.png', fullPage: true });
  await page.locator('#profile-tab-games').click();
  await expect(page.locator('.profile-history tbody tr')).toHaveCount(8);
});
