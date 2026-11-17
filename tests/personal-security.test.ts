import { beforeAll, afterAll, it, expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { buildApp } from '../apps/server/src/app';
import { pool } from '../apps/server/src/database';
import { encodePhoto } from '../apps/server/src/profile-media';
import { consumeAuthBudget } from '../apps/server/src/account-security';
import { defaultPreferences } from '../packages/shared/src/preferences';
let app: Awaited<ReturnType<typeof buildApp>>,
  n = 1;
const ids: string[] = [];
const post = (url: string, payload: object, cookie = '') =>
  app.inject({
    method: 'POST',
    url: '/api' + url,
    payload,
    headers: { origin: 'http://localhost:5173', 'x-plyvra-client': 'web', cookie },
    remoteAddress: `127.45.0.${n++}`,
  });
const get = (url: string, cookie = '') =>
  app.inject({ url: '/api' + url, headers: { cookie }, remoteAddress: `127.46.0.${n++}` });
async function account(verified = true) {
  const username = 'photo_' + randomUUID().slice(0, 8),
    password = 'Local photo security passphrase!';
  const r = await post('/auth/register', {
    username,
    email: username + '@example.test',
    password,
    privacyAccepted: true,
  });
  expect(r.statusCode).toBe(201);
  const id = r.json().user.id;
  ids.push(id);
  if (verified) await pool.query('UPDATE users SET email_verified=true WHERE id=$1', [id]);
  return {
    id,
    username,
    password,
    email: username + '@example.test',
    cookie: String(r.headers['set-cookie']).split(';')[0],
  };
}
const photo = () =>
  sharp({ create: { width: 180, height: 120, channels: 3, background: '#296877' } })
    .jpeg()
    .withMetadata({ exif: { IFD0: { Artist: 'PRIVATE ORIGINAL METADATA' } } })
    .toBuffer();
beforeAll(async () => {
  app = await buildApp();
});
afterAll(async () => {
  await app.close();
  await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [ids]);
  await pool.end();
});
it('decodes raster photos, strips metadata and refuses active formats, forged bytes, huge pixels and oversized files', async () => {
  const out = await encodePhoto(await photo(), 'avatar'),
    meta = await sharp(out).metadata();
  expect(meta.format).toBe('webp');
  expect(meta.exif).toBeUndefined();
  expect(meta.width).toBe(256);
  expect(out.length).toBeLessThan(70000);
  for (const input of [
    Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
    Buffer.from('GIF89a'),
    Buffer.from('RIFFxxxxWEBPgarbage'),
    Buffer.alloc(2 * 1024 * 1024 + 1),
  ])
    await expect(encodePhoto(input, 'avatar')).rejects.toThrow();
  const huge = await sharp({
    create: { width: 4200, height: 4200, channels: 3, background: '#000' },
  })
    .png()
    .toBuffer();
  await expect(encodePhoto(huge, 'avatar')).rejects.toThrow();
});
it('requires accounts and verified mail, isolates background media and respects private profiles and blocks', async () => {
  const a = await account(),
    b = await account(),
    unverified = await account(false),
    image = (await photo()).toString('base64');
  expect((await post('/platform/media/avatar', { image })).statusCode).toBe(401);
  expect((await post('/platform/media/avatar', { image }, unverified.cookie)).statusCode).toBe(403);
  expect((await post('/platform/media/avatar', { image, extra: 'x' }, a.cookie)).statusCode).toBe(
    400,
  );
  const upload = await post('/platform/media/avatar', { image }, a.cookie);
  expect(upload.statusCode).toBe(200);
  const url = upload.json().url as string;
  const stored = await app.inject({ url, headers: { cookie: a.cookie } });
  expect(stored.headers['content-type']).toBe('image/webp');
  expect(stored.headers['cache-control']).toContain('no-store');
  await pool.query(
    'INSERT INTO user_profiles(user_id,public_profile) VALUES($1,false) ON CONFLICT(user_id) DO UPDATE SET public_profile=false',
    [a.id],
  );
  expect((await app.inject({ url, headers: { cookie: b.cookie } })).statusCode).toBe(404);
  await pool.query('UPDATE user_profiles SET public_profile=true WHERE user_id=$1', [a.id]);
  expect((await app.inject({ url })).statusCode).toBe(200);
  await pool.query('INSERT INTO blocks(owner,target) VALUES($1,$2)', [a.id, b.id]);
  expect((await app.inject({ url, headers: { cookie: b.cookie } })).statusCode).toBe(404);
  const bg = await post('/platform/media/background', { image }, a.cookie);
  expect(bg.statusCode).toBe(200);
  expect((await app.inject({ url: bg.json().url })).statusCode).toBe(404);
  const profile = (await get('/platform/profile', a.cookie)).json().profile;
  expect(profile.backgroundUrl).toBe(bg.json().url);
  expect(profile.avatarUrl).toBe(url);
  expect(JSON.stringify(profile)).not.toContain(image);
  const publicProfile = (await get(`/platform/profile/${a.username}`)).json().profile;
  expect(publicProfile).not.toHaveProperty('backgroundUrl');
  expect(publicProfile).not.toHaveProperty('settings');
  expect((await post('/platform/media/avatar', { remove: true }, a.cookie)).statusCode).toBe(200);
  expect((await app.inject({ url, headers: { cookie: a.cookie } })).statusCode).toBe(404);
});
it('persists supported countries and appearance, rejects arbitrary paths and preserves older clients', async () => {
  const a = await account(),
    base = {
      displayName: 'Photo player',
      bio: '',
      avatar: 'navy',
      publicProfile: true,
      showOnline: false,
      invitations: 'friends',
      timezone: 'Europe/Kyiv',
      preferences: { ...defaultPreferences, background: 'aurora', glass: true, board: 'forest' },
    };
  expect((await post('/platform/settings', { ...base, country: 'UA' }, a.cookie)).statusCode).toBe(
    200,
  );
  let p = (await get('/platform/profile', a.cookie)).json().profile;
  expect(p.country).toBe('UA');
  expect(p.settings.preferences.board).toBe('forest');
  expect((await post('/platform/settings', base, a.cookie)).statusCode).toBe(200);
  p = (await get('/platform/profile', a.cookie)).json().profile;
  expect(p.country).toBe('UA');
  for (const extra of [
    { country: 'ZZ' },
    { country: '../secret' },
    { preferences: { ...base.preferences, background: 'url(https://evil.test)' } },
  ])
    expect((await post('/platform/settings', { ...base, ...extra }, a.cookie)).statusCode).toBe(
      400,
    );
});
it('lists only owned opaque session IDs and requires the password before revoking other devices', async () => {
  const a = await account(),
    login = await post('/auth/login', { email: a.email, password: a.password });
  expect(login.statusCode).toBe(200);
  const other = String(login.headers['set-cookie']).split(';')[0];
  expect((await get('/auth/sessions')).statusCode).toBe(401);
  const list = (await get('/auth/sessions', a.cookie)).json().sessions;
  expect(list).toHaveLength(2);
  expect(list.filter((s: { current: boolean }) => s.current)).toHaveLength(1);
  expect(JSON.stringify(list)).not.toMatch(/token|password|email/);
  expect(
    (await post('/auth/revoke-sessions', { password: 'incorrect' }, a.cookie)).statusCode,
  ).toBe(401);
  expect((await post('/auth/revoke-sessions', { password: a.password }, a.cookie)).statusCode).toBe(
    200,
  );
  expect((await get('/auth/me', other)).json().user).toBeNull();
  expect((await get('/auth/me', a.cookie)).json().user.id).toBe(a.id);
});
it('enforces an atomic per-account budget independently of source IP without storing email addresses', async () => {
  const key = 'budget_' + randomUUID();
  const results = await Promise.all(
    Array.from({ length: 20 }, () => consumeAuthBudget('test', key, 5, 60)),
  );
  expect(results.filter(Boolean)).toHaveLength(5);
  expect(
    (await pool.query('SELECT subject FROM auth_throttle WHERE subject=$1', [key])).rowCount,
  ).toBe(0);
});
