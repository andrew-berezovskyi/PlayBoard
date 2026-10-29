import type { FastifyInstance } from 'fastify';
import { createHash } from 'node:crypto';
import argon2 from 'argon2';
import { z } from 'zod';
import { pool } from './database';
import { chessError } from './errors';

export async function consumeAuthBudget(
  purpose: string,
  subject: string,
  max: number,
  minutes: number,
) {
  const key = createHash('sha256').update(`${purpose}:${subject}`).digest('hex');
  const row = (
    await pool.query(
      `INSERT INTO auth_throttle(subject,attempts) VALUES($1,1) ON CONFLICT(subject) DO UPDATE SET attempts=CASE WHEN auth_throttle.started_at<now()-($2*interval '1 minute') THEN 1 ELSE auth_throttle.attempts+1 END,started_at=CASE WHEN auth_throttle.started_at<now()-($2*interval '1 minute') THEN now() ELSE auth_throttle.started_at END RETURNING attempts`,
      [key, minutes],
    )
  ).rows[0];
  return row.attempts <= max;
}
export async function clearLoginBudget(email: string) {
  await pool.query('DELETE FROM auth_throttle WHERE subject=$1', [
    createHash('sha256').update(`login:${email}`).digest('hex'),
  ]);
}
export function registerAccountSecurity(
  app: FastifyInstance,
  deps: {
    cookieName: string;
    hashToken: (s: string) => string;
    sessionUser: (token: string | undefined) => Promise<{ id: string } | null>;
  },
) {
  app.get('/api/auth/sessions', async (req) => {
    const token = req.cookies[deps.cookieName],
      user = await deps.sessionUser(token);
    if (!user || !token) chessError('UNAUTHORIZED', 401);
    const rows = (
      await pool.query(
        'SELECT id,created_at,expires_at,(token_hash=$2) current FROM sessions WHERE user_id=$1 AND expires_at>now() ORDER BY created_at DESC LIMIT 30',
        [user.id, deps.hashToken(token)],
      )
    ).rows;
    return { sessions: rows };
  });
  app.post(
    '/api/auth/revoke-sessions',
    { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } },
    async (req) => {
      const token = req.cookies[deps.cookieName],
        user = await deps.sessionUser(token);
      if (!user || !token) chessError('UNAUTHORIZED', 401);
      const { password } = z
        .object({ password: z.string().min(1).max(128) })
        .strict()
        .parse(req.body);
      const c = await pool.connect();
      try {
        await c.query('BEGIN');
        const row = (
          await c.query('SELECT password_hash FROM users WHERE id=$1 FOR UPDATE', [user.id])
        ).rows[0];
        if (!row || !(await argon2.verify(row.password_hash, password)))
          chessError('INVALID_CREDENTIALS', 401);
        await c.query('DELETE FROM sessions WHERE user_id=$1 AND token_hash<>$2', [
          user.id,
          deps.hashToken(token),
        ]);
        await c.query('COMMIT');
        return { ok: true };
      } catch (error) {
        await c.query('ROLLBACK');
        throw error;
      } finally {
        c.release();
      }
    },
  );
}
