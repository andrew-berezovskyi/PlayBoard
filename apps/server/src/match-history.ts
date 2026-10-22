import type { FastifyInstance } from 'fastify';
import type { Actor } from './chess-service';
import { chessError } from './chess-service';
import { pool } from './database';
import { z } from 'zod';

export const savedMatchLimit = 10;
export async function recentMatches(actor: Actor, savedOnly = false) {
  return (
    await pool.query(
      `SELECT m.id,'chess' game,m.status,m.created_at,m.updated_at,m.result,m.time_control,m.difficulty,m.ranked,m.mode='bot' bot,p.side your_side,
      (SELECT display_name FROM chess_participants WHERE match_id=m.id AND side<>p.side) opponent,
      jsonb_array_length(m.state->'moves') move_count, s.match_id IS NOT NULL saved
    FROM chess_matches m JOIN chess_participants p ON p.match_id=m.id
    LEFT JOIN saved_matches s ON s.match_id=m.id AND s.user_id=$2
    WHERE p.identity=$1 AND (NOT $3 OR s.match_id IS NOT NULL)
    UNION ALL
    SELECT m.id,m.game,m.status,m.created_at,m.updated_at,m.result,m.time_control,m.difficulty,m.ranked,m.mode='bot' bot,p.side your_side,
      (SELECT display_name FROM board_participants WHERE match_id=m.id AND side<>p.side) opponent,
      jsonb_array_length(m.state->'history') move_count, s.match_id IS NOT NULL saved
    FROM board_matches m JOIN board_participants p ON p.match_id=m.id
    LEFT JOIN saved_matches s ON s.match_id=m.id AND s.user_id=$2
    WHERE p.identity=$1 AND (NOT $3 OR s.match_id IS NOT NULL)
    ORDER BY updated_at DESC LIMIT 20`,
      [actor.identity, actor.userId, savedOnly],
    )
  ).rows;
}

export function registerSavedMatches(
  app: FastifyInstance,
  actorFrom: (cookies: Record<string, string | undefined>) => Promise<Actor | null>,
) {
  app.get('/api/platform/saved', async (req) => {
    const actor = await actorFrom(req.cookies);
    if (!actor?.userId) chessError('UNAUTHORIZED', 401);
    return { matches: await recentMatches(actor, true), limit: savedMatchLimit };
  });
  app.post('/api/platform/saved/:id', async (req) => {
    const actor = await actorFrom(req.cookies);
    if (!actor?.userId) chessError('UNAUTHORIZED', 401);
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const { game, saved } = z
      .object({ game: z.enum(['chess', 'checkers', 'wayline']), saved: z.boolean() })
      .strict()
      .parse(req.body);
    const table = game === 'chess' ? 'chess' : 'board';
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      // Serialize saves for the account so concurrent devices cannot exceed 10.
      await client.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [actor.userId]);
      const match = (
        await client.query(
          `SELECT m.status ${table === 'board' ? ',m.game' : ''} FROM ${table}_matches m
         WHERE m.id=$1 AND EXISTS (SELECT 1 FROM ${table}_participants p WHERE p.match_id=m.id AND p.identity=$2) FOR UPDATE`,
          [id, actor.identity],
        )
      ).rows[0];
      if (!match || (table === 'board' && match.game !== game)) chessError('NOT_FOUND', 404);
      if (saved && match.status !== 'finished') chessError('MATCH_NOT_FINISHED', 409);
      if (saved) {
        const exists = await client.query(
          'SELECT 1 FROM saved_matches WHERE user_id=$1 AND match_id=$2',
          [actor.userId, id],
        );
        if (!exists.rowCount) {
          const count = Number(
            (
              await client.query('SELECT count(*) FROM saved_matches WHERE user_id=$1', [
                actor.userId,
              ])
            ).rows[0].count,
          );
          if (count >= savedMatchLimit) chessError('SAVED_LIMIT', 409);
          await client.query('INSERT INTO saved_matches(user_id,match_id,game) VALUES($1,$2,$3)', [
            actor.userId,
            id,
            game,
          ]);
        }
      } else
        await client.query('DELETE FROM saved_matches WHERE user_id=$1 AND match_id=$2', [
          actor.userId,
          id,
        ]);
      const count = Number(
        (await client.query('SELECT count(*) FROM saved_matches WHERE user_id=$1', [actor.userId]))
          .rows[0].count,
      );
      await client.query('COMMIT');
      return { saved, count, limit: savedMatchLimit };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  });
}
