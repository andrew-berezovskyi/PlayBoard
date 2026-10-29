import type { FastifyInstance } from 'fastify';
import type { PoolClient } from 'pg';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { z } from 'zod';
import { pool } from './database';
import type { Actor } from './chess-service';
import { chessError } from './errors';
import { consumeAuthBudget } from './account-security';

const limit = 2 * 1024 * 1024;
const kindSchema = z.enum(['avatar', 'background']);
let processing = 0;
export async function encodePhoto(input: Buffer, kind: 'avatar' | 'background') {
  if (input.length > limit) chessError('PHOTO_TOO_LARGE', 413);
  // Reject active formats before invoking a decoder. Browser MIME and extensions are untrusted.
  const png = input.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const jpeg = input[0] === 255 && input[1] === 216 && input[2] === 255;
  const webp =
    input.subarray(0, 4).toString() === 'RIFF' && input.subarray(8, 12).toString() === 'WEBP';
  if (!png && !jpeg && !webp) chessError('INVALID_PHOTO');
  if (processing >= 2) chessError('UPLOAD_BUSY', 503);
  processing++;
  try {
    const image = sharp(input, {
      limitInputPixels: 16_777_216,
      failOn: 'warning',
      animated: false,
    });
    const meta = await image.metadata();
    if (
      !['png', 'jpeg', 'webp'].includes(meta.format ?? '') ||
      (meta.pages ?? 1) !== 1 ||
      !meta.width ||
      !meta.height ||
      meta.width < 32 ||
      meta.height < 32
    )
      chessError('INVALID_PHOTO');
    const output = await image
      .rotate()
      .resize(kind === 'avatar' ? 256 : 1600, kind === 'avatar' ? 256 : 1600, {
        fit: kind === 'avatar' ? 'cover' : 'inside',
        withoutEnlargement: kind !== 'avatar',
      })
      .webp({ quality: kind === 'avatar' ? 80 : 70, effort: 3 })
      .timeout({ seconds: 8 })
      .toBuffer();
    if (output.length > (kind === 'avatar' ? 70000 : 400000)) chessError('PHOTO_TOO_LARGE', 413);
    return output; // Sharp strips EXIF/GPS and other original metadata by default.
  } catch (error) {
    if ((error as { publicCode?: string }).publicCode) throw error;
    chessError('INVALID_PHOTO');
  } finally {
    processing--;
  }
}
export function mediaUrl(username: string, kind: string, version: string) {
  return `/api/platform/media/${encodeURIComponent(username)}/${kind}/${version}`;
}
export async function participantAppearance(
  c: PoolClient,
  seats: { user_id: string | null; side: string }[],
) {
  const ids = seats.map((s) => s.user_id).filter(Boolean);
  const rows = (
    await c.query<{ id: string; username: string; country: string | null; version: string | null }>(
      `SELECT u.id,u.username,p.country,m.version FROM users u LEFT JOIN user_profiles p ON p.user_id=u.id LEFT JOIN profile_media m ON m.user_id=u.id AND m.kind='avatar' WHERE u.id=ANY($1::uuid[])`,
      [ids],
    )
  ).rows;
  return Object.fromEntries(
    seats.map((s) => {
      const row = rows.find((r) => r.id === s.user_id);
      return [
        s.side,
        {
          country: row?.country ?? null,
          avatarUrl: row?.version ? mediaUrl(row.username, 'avatar', row.version) : null,
        },
      ];
    }),
  );
}
export function registerMedia(
  app: FastifyInstance,
  actorFrom: (cookies: Record<string, string | undefined>) => Promise<Actor | null>,
) {
  app.post(
    '/api/platform/media/:kind',
    { bodyLimit: 2_800_000, config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (req) => {
      const actor = await actorFrom(req.cookies);
      if (!actor?.userId) chessError('UNAUTHORIZED', 401);
      const { kind } = z.object({ kind: kindSchema }).parse(req.params);
      const body = z
        .union([
          z.object({ remove: z.literal(true) }).strict(),
          z
            .object({
              image: z
                .string()
                .max(2_796_204)
                .regex(/^[A-Za-z0-9+/]+={0,2}$/),
            })
            .strict(),
        ])
        .parse(req.body);
      if ('remove' in body) {
        await pool.query('DELETE FROM profile_media WHERE user_id=$1 AND kind=$2', [
          actor.userId,
          kind,
        ]);
        return { url: null };
      }
      const owner = (
        await pool.query('SELECT username,email_verified FROM users WHERE id=$1', [actor.userId])
      ).rows[0];
      if (!owner?.email_verified) chessError('EMAIL_NOT_VERIFIED', 403);
      if (!(await consumeAuthBudget('photo', actor.userId, 12, 60)))
        chessError('TOO_MANY_REQUESTS', 429);
      const bytes = Buffer.from(body.image, 'base64');
      if (bytes.toString('base64') !== body.image) chessError('INVALID_PHOTO');
      const content = await encodePhoto(bytes, kind),
        version = randomUUID();
      await pool.query(
        'INSERT INTO profile_media(user_id,kind,version,content) VALUES($1,$2,$3,$4) ON CONFLICT(user_id,kind) DO UPDATE SET version=$3,content=$4,updated_at=now()',
        [actor.userId, kind, version, content],
      );
      return { url: mediaUrl(owner.username, kind, version) };
    },
  );
  app.get('/api/platform/media/:username/:kind/:version', async (req, reply) => {
    const v = z
      .object({
        username: z.string().regex(/^[a-z0-9_]{3,24}$/),
        kind: kindSchema,
        version: z.uuid(),
      })
      .parse(req.params);
    const actor = await actorFrom(req.cookies);
    const row = (
      await pool.query(
        `SELECT u.id,p.public_profile,m.content FROM users u JOIN profile_media m ON m.user_id=u.id LEFT JOIN user_profiles p ON p.user_id=u.id WHERE u.username=$1 AND m.kind=$2 AND m.version=$3`,
        [v.username, v.kind, v.version],
      )
    ).rows[0];
    if (!row) chessError('NOT_FOUND', 404);
    const own = row.id === actor?.userId;
    if (
      !own &&
      actor?.userId &&
      (
        await pool.query(
          'SELECT 1 FROM blocks WHERE (owner=$1 AND target=$2) OR (owner=$2 AND target=$1)',
          [actor.userId, row.id],
        )
      ).rowCount
    )
      chessError('NOT_FOUND', 404);
    if (!own && (v.kind === 'background' || !row.public_profile)) {
      let opponent = false;
      if (v.kind === 'avatar' && actor)
        for (const table of ['chess_participants', 'board_participants']) {
          if (
            (
              await pool.query(
                `SELECT 1 FROM ${table} a JOIN ${table} b ON b.match_id=a.match_id WHERE a.identity=$1 AND b.user_id=$2 LIMIT 1`,
                [actor.identity, row.id],
              )
            ).rowCount
          ) {
            opponent = true;
            break;
          }
        }
      if (!opponent) chessError('NOT_FOUND', 404);
    }
    return reply
      .type('image/webp')
      .header('Cache-Control', 'private, no-store')
      .header('Content-Disposition', `inline; filename="${v.kind}.webp"`)
      .send(row.content);
  });
}
