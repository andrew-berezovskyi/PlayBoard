import { Worker } from 'node:worker_threads';
import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
function choose(
  fen: string,
  difficulty: string,
): Promise<{ move: { from: string; to: string }; completedDepth: number }> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../apps/server/src/bot-worker.mjs', import.meta.url), {
      workerData: { fen, difficulty },
    });
    const timer = setTimeout(() => {
      void worker.terminate();
      reject(new Error('timeout'));
    }, 5000);
    worker.once('message', (result) => {
      clearTimeout(timer);
      void worker.terminate();
      resolve(result);
    });
    worker.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}
describe('server chess tactics', () => {
  it('advanced finds a forced mate rather than chasing material', async () => {
    const fen = '7k/5Q2/6K1/8/8/8/8/8 w - - 0 1';
    const result = await choose(fen, 'advanced');
    const chess = new Chess(fen);
    chess.move(result.move);
    expect(chess.isCheckmate()).toBe(true);
  });
  it('stronger levels reject a poisoned rook that loses the queen', async () => {
    const fen = '6k1/8/4p3/3r4/8/8/8/3Q2K1 w - - 0 1';
    expect((await choose(fen, 'beginner')).move.to).toBe('d5');
    for (const level of ['intermediate', 'advanced'])
      expect((await choose(fen, level)).move.to).not.toBe('d5');
  });
  it('all levels return legal opening moves within their worker budget', async () => {
    for (const difficulty of ['beginner', 'intermediate', 'advanced']) {
      const chess = new Chess();
      const result = await choose(chess.fen(), difficulty);
      expect(chess.move(result.move)).toBeTruthy();
      expect(result.completedDepth).toBeGreaterThan(0);
    }
  });
});
