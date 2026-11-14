import { parentPort, workerData } from 'node:worker_threads';
import { Chess } from 'chess.js';
const chess = new Chess(workerData.fen);
const levels = {
  beginner: { depth: 1, ms: 100 },
  intermediate: { depth: 3, ms: 650 },
  advanced: { depth: 6, ms: 2200 },
};
const limits = levels[workerData.difficulty] ?? levels.intermediate;
const deadline = Date.now() + limits.ms,
  values = { p: 100, n: 320, b: 335, r: 500, q: 900, k: 0 };
let nodes = 0;
function evaluate() {
  let score = 0;
  const board = chess.board().flat().filter(Boolean);
  const nonPawnMaterial = board.reduce(
    (sum, p) => sum + (p.type !== 'p' && p.type !== 'k' ? values[p.type] : 0),
    0,
  );
  const endgame = nonPawnMaterial < 2400;
  const bishops = { w: 0, b: 0 };
  const pawns = { w: Array(8).fill(0), b: Array(8).fill(0) };
  for (const p of board) {
    if (p.type === 'b') bishops[p.color]++;
    if (p.type === 'p') pawns[p.color][p.square.charCodeAt(0) - 97]++;
  }
  for (const row of chess.board())
    for (const p of row) {
      if (!p) continue;
      const file = p.square.charCodeAt(0) - 97,
        rank = Number(p.square[1]) - 1;
      const center = 14 - 2 * (Math.abs(file - 3.5) + Math.abs(rank - 3.5));
      const advancement = p.color === 'w' ? rank : 7 - rank;
      const position =
        p.type === 'p' ? advancement * 7 : p.type === 'n' || p.type === 'b' ? center * 4 : 0;
      let strategy = 0;
      if (p.type === 'k')
        strategy = endgame
          ? center * 5
          : -center * 5 + (advancement === 0 && (file === 6 || file === 2) ? 35 : 0);
      if (p.type === 'p') {
        if (pawns[p.color][file] > 1) strategy -= 15;
        if (!(pawns[p.color][file - 1] || pawns[p.color][file + 1])) strategy -= 12;
        const passed = !board.some(
          (q) =>
            q.type === 'p' &&
            q.color !== p.color &&
            Math.abs(q.square.charCodeAt(0) - 97 - file) <= 1 &&
            (p.color === 'w' ? Number(q.square[1]) - 1 > rank : Number(q.square[1]) - 1 < rank),
        );
        if (passed) strategy += advancement * advancement * (endgame ? 5 : 2);
      }
      if (p.type === 'r' && !pawns[p.color][file]) strategy += 20;
      score += (p.color === 'w' ? 1 : -1) * (values[p.type] + position + strategy);
    }
  score += (bishops.w >= 2 ? 30 : 0) - (bishops.b >= 2 ? 30 : 0);
  return score * (chess.turn() === 'w' ? 1 : -1);
}
function ordered() {
  return chess
    .moves({ verbose: true })
    .sort(
      (a, b) =>
        (values[b.captured] ?? 0) * 10 -
        (values[b.piece] ?? 0) -
        ((values[a.captured] ?? 0) * 10 - (values[a.piece] ?? 0)),
    );
}
// Resolve tactical exchanges before evaluating a leaf (the horizon effect).
function quiet(alpha, beta, ply, extension) {
  if (Date.now() > deadline) throw new Error('BUDGET');
  if (chess.isCheckmate()) return -100000 + ply;
  if (chess.isDraw()) return 0;
  const checked = chess.isCheck();
  const stand = evaluate();
  if (extension >= 6) return stand;
  if (!checked) {
    if (stand >= beta) return stand;
    alpha = Math.max(alpha, stand);
  }
  for (const move of ordered()) {
    if (!checked && !move.captured && !move.promotion) continue;
    chess.move(move);
    let score;
    try {
      score = -quiet(-beta, -alpha, ply + 1, extension + 1);
    } finally {
      chess.undo();
    }
    if (score >= beta) return score;
    alpha = Math.max(alpha, score);
  }
  return alpha;
}
function search(depth, alpha, beta, ply) {
  nodes++;
  if ((nodes & 63) === 0 && Date.now() > deadline) throw new Error('BUDGET');
  if (chess.isCheckmate()) return -100000 + ply;
  if (chess.isDraw()) return 0;
  if (depth === 0)
    return workerData.difficulty === 'beginner' ? evaluate() : quiet(alpha, beta, ply, 0);
  let best = -Infinity;
  for (const m of ordered()) {
    chess.move(m);
    let score;
    try {
      score = -search(depth - 1, -beta, -alpha, ply + 1);
    } finally {
      chess.undo();
    }
    best = Math.max(best, score);
    alpha = Math.max(alpha, score);
    if (alpha >= beta) break;
  }
  return best;
}
const moves = ordered();
let best = moves[0],
  completedDepth = 0;
for (let depth = 1; depth <= limits.depth; depth++) {
  let candidate = best,
    value = -Infinity;
  try {
    for (const move of moves) {
      if (Date.now() > deadline) throw new Error('BUDGET');
      chess.move(move);
      let score;
      try {
        score = -search(depth - 1, -Infinity, -value, 1);
      } finally {
        chess.undo();
      }
      if (score > value) {
        value = score;
        candidate = move;
      }
    }
    best = candidate;
    completedDepth = depth;
    moves.sort((a, b) => Number(b === best) - Number(a === best));
  } catch {
    break;
  }
}
parentPort.postMessage({
  move: best
    ? { from: best.from, to: best.to, ...(best.promotion ? { promotion: best.promotion } : {}) }
    : null,
  nodes,
  completedDepth,
});
