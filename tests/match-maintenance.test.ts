import Fastify from 'fastify';
import { afterEach, expect, it, vi } from 'vitest';
import { scheduledMaintenance, pendingMatches } from '../apps/server/src/match-maintenance';
import { pool } from '../apps/server/src/database';

afterEach(() => vi.useRealTimers());

it('sleeps when idle, wakes on a game write and schedules the next actual deadline', async () => {
  vi.useFakeTimers();
  const app = Fastify();
  const run = vi
    .fn<() => Promise<number | null>>()
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce(5000)
    .mockResolvedValue(null);
  scheduledMaintenance(app, '/api/chess/', run);
  app.post('/api/chess/example', async () => ({ ok: true }));
  await app.ready();
  try {
    await vi.advanceTimersByTimeAsync(100);
    expect(run).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(600000);
    expect(run).toHaveBeenCalledTimes(1);
    await app.inject({ method: 'POST', url: '/api/chess/example' });
    await vi.advanceTimersByTimeAsync(100);
    expect(run).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(4999);
    expect(run).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(run).toHaveBeenCalledTimes(3);
  } finally {
    await app.close();
  }
});

it('uses valid PostgreSQL deadline queries for both game engines', async () => {
  try {
    for (const game of ['chess', 'board'] as const) {
      const task = pendingMatches(game);
      await expect(pool.query(task.due)).resolves.toHaveProperty('rows');
      const next = await task.next();
      expect(next === null || typeof next === 'number').toBe(true);
    }
  } finally {
    await pool.end();
  }
});
