import type { FastifyInstance } from 'fastify';
import { pool } from './database';

// These identifiers are fixed by source code, never by a request.
export function pendingMatches(game: 'chess' | 'board') {
  const table = `${game}_matches`,
    seats = `${game}_participants`;
  const side =
    game === 'chess'
      ? "CASE WHEN m.state->>'fen' LIKE '% w %' THEN 'w' ELSE 'b' END"
      : "m.state->>'turn'";
  const deadline = `m.turn_started_at+(CASE WHEN (${side})='w' THEN m.white_ms ELSE m.black_ms END)*interval '1 millisecond'`;
  const bot = `m.mode='bot' AND EXISTS (SELECT 1 FROM ${seats} p WHERE p.match_id=m.id AND p.side=(${side}) AND p.identity LIKE 'bot:%')`;
  return {
    due: `SELECT m.id FROM ${table} m WHERE m.status='active' AND ((${bot}) OR (m.time_control<>'none' AND ${deadline}<=now())) LIMIT 100`,
    next: async (): Promise<number | null> => {
      const {
        rows: [row],
      } = await pool.query<{ deadline: Date | null; bot: boolean }>(
        `SELECT min(CASE WHEN m.time_control<>'none' THEN ${deadline} END) AS deadline, coalesce(bool_or(${bot}),false) AS bot FROM ${table} m WHERE m.status='active'`,
      );
      if (row.bot) return 2000;
      return row.deadline ? Math.max(100, row.deadline.getTime() - Date.now() + 25) : null;
    },
  };
}

export function scheduledMaintenance(
  app: FastifyInstance,
  prefix: string,
  run: () => Promise<number | null>,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running = false,
    rerun = false,
    closed = false;
  function schedule(delay: number) {
    if (closed) return;
    clearTimeout(timer);
    timer = setTimeout(() => void tick(), Math.min(delay, 2147483647));
    timer.unref();
  }
  async function tick() {
    if (running || closed) return;
    running = true;
    let next: number | null;
    try {
      next = await run();
    } catch {
      app.log.error('Match maintenance failed');
      next = 60000;
    } finally {
      running = false;
    }
    if (closed) return;
    if (rerun) {
      rerun = false;
      schedule(100);
    } else if (next !== null) schedule(next);
  }
  function wake() {
    if (closed) return;
    if (running) rerun = true;
    else schedule(100);
  }
  // HTTP writes and Socket.IO notifications both move the next deadline.
  app.addHook('onResponse', async (request) => {
    if (request.method === 'POST' && request.url.startsWith(prefix)) wake();
  });
  app.addHook('onReady', async () => {
    wake();
  });
  app.addHook('preClose', async () => {
    closed = true;
    clearTimeout(timer);
  });
  return { wake };
}
