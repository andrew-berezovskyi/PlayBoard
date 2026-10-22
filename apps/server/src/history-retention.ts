import { pool } from './database';

export const historyRetentionDays = 90;
// Full finished-match records/events and abandoned waiting rooms expire. Result/XP/rating ledgers are
// compact accounting data and must survive for statistics and abuse controls.
export async function pruneMatchHistory(apply = false, batch = 100) {
  const client = await pool.connect();
  const counts = { chess: 0, board: 0 };
  try {
    await client.query('BEGIN');
    const locked = (await client.query('SELECT pg_try_advisory_xact_lock(726459) locked')).rows[0]
      .locked;
    if (!locked) {
      await client.query('ROLLBACK');
      return counts;
    }
    for (const kind of ['chess', 'board'] as const) {
      const ids = (
        await client.query<{ id: string }>(
          `SELECT m.id FROM ${kind}_matches m WHERE
          ((m.status='finished' AND m.updated_at < now() - ($1 * interval '1 day'))
           OR (m.status='waiting' AND m.created_at < now() - interval '30 days'))
          AND NOT EXISTS (SELECT 1 FROM saved_matches s WHERE s.match_id=m.id)
          ORDER BY m.updated_at LIMIT $2 FOR UPDATE OF m SKIP LOCKED`,
          [historyRetentionDays, batch],
        )
      ).rows.map((row) => row.id);
      counts[kind] = ids.length;
      if (apply && ids.length) {
        // Queue/rematch pointers are navigation aids, not accounting records.
        await client.query(
          `UPDATE ${kind}_queue SET matched_id=NULL WHERE matched_id=ANY($1::uuid[])`,
          [ids],
        );
        await client.query(
          `UPDATE ${kind}_matches SET rematch_id=NULL WHERE rematch_id=ANY($1::uuid[])`,
          [ids],
        );
        await client.query(
          `DELETE FROM ${kind}_matches WHERE id=ANY($1::uuid[]) AND NOT EXISTS (SELECT 1 FROM saved_matches s WHERE s.match_id=${kind}_matches.id)`,
          [ids],
        );
      }
    }
    await client.query('COMMIT');
    return counts;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
