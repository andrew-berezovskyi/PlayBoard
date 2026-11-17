import { beforeAll, afterAll, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { buildApp } from '../apps/server/src/app';
import { pool } from '../apps/server/src/database';
import { pruneMatchHistory } from '../apps/server/src/history-retention';

let app: Awaited<ReturnType<typeof buildApp>>,
  address = 1;
const users: string[] = [],
  matches: string[] = [];
const headers = (cookie = '') => ({
  origin: 'http://localhost:5173',
  'x-plyvra-client': 'web',
  cookie,
});
const post = (path: string, payload: object, cookie = '') =>
  app.inject({
    method: 'POST',
    url: `/api${path}`,
    payload,
    headers: headers(cookie),
    remoteAddress: `127.33.0.${address++}`,
  });
const get = (path: string, cookie = '') =>
  app.inject({
    url: `/api${path}`,
    headers: headers(cookie),
    remoteAddress: `127.34.0.${address++}`,
  });
async function account() {
  const username = `saved_${randomUUID().slice(0, 8)}`;
  const result = await post('/auth/register', {
    username,
    email: `${username}@example.test`,
    password: 'Local saved games passphrase!',
    privacyAccepted: true,
  });
  expect(result.statusCode).toBe(201);
  users.push(result.json().user.id);
  return {
    id: result.json().user.id as string,
    cookie: String(result.headers['set-cookie']).split(';')[0],
  };
}
async function match(game: 'chess' | 'checkers' | 'wayline', cookie: string, finish = true) {
  const base = game === 'chess' ? 'chess' : 'board';
  const created = await post(
    `/${base}/matches`,
    {
      ...(game === 'chess' ? {} : { game }),
      mode: 'bot',
      side: 'w',
      difficulty: 'beginner',
      timeControl: 'none',
    },
    cookie,
  );
  expect(created.statusCode).toBe(200);
  const m = created.json().match;
  matches.push(m.id);
  if (finish) {
    const done = await post(
      `/${base}/matches/${m.id}/actions`,
      { actionId: randomUUID(), expectedVersion: m.version, action: { type: 'resign' } },
      cookie,
    );
    expect(done.statusCode).toBe(200);
    expect(done.json().match.status).toBe('finished');
  }
  return m.id as string;
}
beforeAll(async () => {
  app = await buildApp();
});
afterAll(async () => {
  await app.close();
  await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [users]);
  for (const kind of ['chess', 'board']) {
    await pool.query(`UPDATE ${kind}_matches SET rematch_id=NULL WHERE id=ANY($1::uuid[])`, [
      matches,
    ]);
    await pool.query(`DELETE FROM ${kind}_queue WHERE matched_id=ANY($1::uuid[])`, [matches]);
    await pool.query(`DELETE FROM ${kind}_matches WHERE id=ANY($1::uuid[])`, [matches]);
  }
  await pool.end();
});

it('saved matches require an account, participation, the correct game and completion', async () => {
  const owner = await account(),
    outsider = await account();
  const id = await match('checkers', owner.cookie),
    active = await match('wayline', owner.cookie, false);
  expect((await get('/platform/saved')).statusCode).toBe(401);
  expect((await post(`/platform/saved/${id}`, { game: 'checkers', saved: true })).statusCode).toBe(
    401,
  );
  expect(
    (await post(`/platform/saved/${id}`, { game: 'checkers', saved: true }, outsider.cookie))
      .statusCode,
  ).toBe(404);
  expect(
    (await post(`/platform/saved/${id}`, { game: 'wayline', saved: true }, owner.cookie))
      .statusCode,
  ).toBe(404);
  expect(
    (await post(`/platform/saved/${active}`, { game: 'wayline', saved: true }, owner.cookie)).json()
      .error,
  ).toBe('MATCH_NOT_FINISHED');
  expect(
    (await post('/platform/saved/not-a-uuid', { game: 'checkers', saved: true }, owner.cookie))
      .statusCode,
  ).toBe(400);
  expect(
    (
      await post(
        `/platform/saved/${id}`,
        { game: 'checkers', saved: true, extra: true },
        owner.cookie,
      )
    ).statusCode,
  ).toBe(400);
  expect((await get('/platform/saved', outsider.cookie)).json().matches).toEqual([]);
});

it('all three engines preserve saved replays and idempotent save/unsave state', async () => {
  const owner = await account();
  for (const game of ['chess', 'checkers', 'wayline'] as const) {
    const id = await match(game, owner.cookie);
    for (let i = 0; i < 2; i++)
      expect(
        (await post(`/platform/saved/${id}`, { game, saved: true }, owner.cookie)).statusCode,
      ).toBe(200);
    const recent = (await get('/platform/recent', owner.cookie))
      .json()
      .matches.find((m: { id: string }) => m.id === id);
    expect(recent.saved).toBe(true);
    const replay = await get(
      `/${game === 'chess' ? 'chess' : 'board'}/matches/${id}`,
      owner.cookie,
    );
    expect(replay.statusCode).toBe(200);
    expect(replay.json().match.status).toBe('finished');
  }
  const saved = (await get('/platform/saved', owner.cookie)).json();
  expect(saved.matches).toHaveLength(3);
  expect(saved.limit).toBe(10);
  const entry = saved.matches[0];
  for (let i = 0; i < 2; i++)
    expect(
      (await post(`/platform/saved/${entry.id}`, { game: entry.game, saved: false }, owner.cookie))
        .statusCode,
    ).toBe(200);
  expect((await get('/platform/saved', owner.cookie)).json().matches).toHaveLength(2);
});

it('simultaneous requests cannot exceed the 10-game account limit', async () => {
  const owner = await account(),
    ids: string[] = [];
  for (let i = 0; i < 11; i++) ids.push(await match('checkers', owner.cookie));
  const responses = await Promise.all(
    ids.map((id) => post(`/platform/saved/${id}`, { game: 'checkers', saved: true }, owner.cookie)),
  );
  expect(responses.filter((response) => response.statusCode === 200)).toHaveLength(10);
  expect(responses.filter((response) => response.json().error === 'SAVED_LIMIT')).toHaveLength(1);
  const saved = (await get('/platform/saved', owner.cookie)).json().matches;
  expect(saved).toHaveLength(10);
  expect(
    (await post(`/platform/saved/${saved[0].id}`, { game: 'checkers', saved: true }, owner.cookie))
      .statusCode,
  ).toBe(200);
  const remaining = ids.find((id) => !saved.some((entry: { id: string }) => entry.id === id))!;
  await post(`/platform/saved/${saved[0].id}`, { game: 'checkers', saved: false }, owner.cookie);
  expect(
    (await post(`/platform/saved/${remaining}`, { game: 'checkers', saved: true }, owner.cookie))
      .statusCode,
  ).toBe(200);
});

it('retention removes only old unsaved finished payloads and preserves accounting and saved games', async () => {
  const owner = await account();
  for (const game of ['chess', 'checkers', 'wayline'] as const) {
    const kind = game === 'chess' ? 'chess' : 'board';
    const old = await match(game, owner.cookie),
      kept = await match(game, owner.cookie),
      active = await match(game, owner.cookie, false),
      fresh = await match(game, owner.cookie);
    await post(`/platform/saved/${kept}`, { game, saved: true }, owner.cookie);
    await pool.query(
      `UPDATE ${kind}_matches SET updated_at=now()-interval '91 days' WHERE id=ANY($1::uuid[])`,
      [[old, kept, active]],
    );
    await pool.query(`UPDATE ${kind}_matches SET rematch_id=$1 WHERE id=$2`, [old, fresh]);
    const before = (
      await pool.query('SELECT count(*) FROM match_results WHERE user_id=$1', [owner.id])
    ).rows[0].count;
    await pruneMatchHistory(false);
    expect((await pool.query(`SELECT 1 FROM ${kind}_matches WHERE id=$1`, [old])).rowCount).toBe(1);
    await pruneMatchHistory(true);
    expect((await pool.query(`SELECT 1 FROM ${kind}_matches WHERE id=$1`, [old])).rowCount).toBe(0);
    expect(
      (await pool.query(`SELECT 1 FROM ${kind}_events WHERE match_id=$1`, [old])).rowCount,
    ).toBe(0);
    for (const id of [kept, active, fresh])
      expect((await pool.query(`SELECT 1 FROM ${kind}_matches WHERE id=$1`, [id])).rowCount).toBe(
        1,
      );
    expect(
      (await pool.query(`SELECT rematch_id FROM ${kind}_matches WHERE id=$1`, [fresh])).rows[0]
        .rematch_id,
    ).toBeNull();
    expect(
      (await pool.query('SELECT count(*) FROM match_results WHERE user_id=$1', [owner.id])).rows[0]
        .count,
    ).toBe(before);
    expect((await get(`/${kind}/matches/${kept}`, owner.cookie)).statusCode).toBe(200);
  }
  expect((await get('/platform/saved', owner.cookie)).json().matches).toHaveLength(3);
});

it('expires abandoned waiting rooms after 30 days while keeping fresh invitations', async () => {
  const owner = await account();
  for (const game of ['chess', 'checkers', 'wayline'] as const) {
    const kind = game === 'chess' ? 'chess' : 'board';
    const ids: string[] = [];
    for (let i = 0; i < 2; i++) {
      const response = await post(
        `/${kind}/matches`,
        {
          ...(game === 'chess' ? {} : { game }),
          mode: 'private',
          side: 'w',
          difficulty: 'beginner',
          timeControl: 'none',
        },
        owner.cookie,
      );
      expect(response.statusCode).toBe(200);
      ids.push(response.json().match.id);
      matches.push(response.json().match.id);
    }
    await pool.query(`UPDATE ${kind}_matches SET created_at=now()-interval '31 days' WHERE id=$1`, [
      ids[0],
    ]);
    await pruneMatchHistory(false);
    expect((await get(`/${kind}/matches/${ids[0]}`, owner.cookie)).statusCode).toBe(200);
    await pruneMatchHistory(true);
    expect((await pool.query(`SELECT 1 FROM ${kind}_matches WHERE id=$1`, [ids[0]])).rowCount).toBe(
      0,
    );
    expect((await get(`/${kind}/matches/${ids[1]}`, owner.cookie)).statusCode).toBe(200);
  }
});

it('a save by either participant protects a private replay after the other player unsaves it', async () => {
  const a = await account(),
    b = await account();
  const created = await post(
    '/board/matches',
    { game: 'wayline', mode: 'private', side: 'w', difficulty: 'beginner', timeControl: 'none' },
    a.cookie,
  );
  expect(created.statusCode).toBe(200);
  const id = created.json().match.id;
  matches.push(id);
  expect((await post('/board/join', { invite: created.json().invite }, b.cookie)).statusCode).toBe(
    200,
  );
  const current = (await get(`/board/matches/${id}`, a.cookie)).json().match;
  expect(
    (
      await post(
        `/board/matches/${id}/actions`,
        { actionId: randomUUID(), expectedVersion: current.version, action: { type: 'resign' } },
        a.cookie,
      )
    ).statusCode,
  ).toBe(200);
  for (const player of [a, b])
    expect(
      (await post(`/platform/saved/${id}`, { game: 'wayline', saved: true }, player.cookie))
        .statusCode,
    ).toBe(200);
  await post(`/platform/saved/${id}`, { game: 'wayline', saved: false }, a.cookie);
  await pool.query("UPDATE board_matches SET updated_at=now()-interval '91 days' WHERE id=$1", [
    id,
  ]);
  await pruneMatchHistory(true);
  expect((await get(`/board/matches/${id}`, b.cookie)).statusCode).toBe(200);
  expect((await get('/platform/saved', a.cookie)).json().matches).toEqual([]);
  expect((await get('/platform/saved', b.cookie)).json().matches).toHaveLength(1);
  await pool.query('DELETE FROM users WHERE id=$1', [b.id]);
  await pruneMatchHistory(true);
  expect((await pool.query('SELECT 1 FROM board_matches WHERE id=$1', [id])).rowCount).toBe(0);
  expect(
    (await pool.query('SELECT 1 FROM match_results WHERE match_id=$1 AND user_id=$2', [id, a.id]))
      .rowCount,
  ).toBe(1);
});
