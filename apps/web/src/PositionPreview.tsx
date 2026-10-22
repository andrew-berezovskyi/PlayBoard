import type { PieceSymbol } from 'chess.js';
import type { GameId } from '../../../packages/shared/src/contracts';
import { ChessPiece } from './ChessPiece';
import { BoardPiece } from './BoardPiece';
export type PreviewState = { fen: string } | { board: number[] };

// Actual lesson positions rendered with our existing game pieces, without interaction.
export function PositionPreview({
  game,
  state,
  label,
}: {
  game: GameId;
  state?: PreviewState;
  label: string;
}) {
  const size = game === 'wayline' ? 5 : 8;
  const fen = state && 'fen' in state ? state.fen : 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
  const chess = fen
    .split(' ')[0]
    .split('/')
    .flatMap((rank) =>
      [...rank].flatMap((piece) =>
        /[1-8]/.test(piece) ? Array<string>(Number(piece)).fill('') : [piece],
      ),
    );
  const board =
    state && 'board' in state
      ? state.board
      : Array.from({ length: size * size }, (_, i) => {
          const row = Math.floor(i / size),
            col = i % size;
          if (game === 'wayline')
            return row === 0 ? (col === 2 ? -2 : -1) : row === 4 ? (col === 2 ? 2 : 1) : 0;
          return (row + col) % 2 === 1 ? (row < 3 ? -1 : row > 4 ? 1 : 0) : 0;
        });
  return (
    <div className="position-preview" role="img" aria-label={label}>
      <div
        className="position-grid"
        style={{
          gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${size}, minmax(0, 1fr))`,
        }}
      >
        {Array.from({ length: size * size }, (_, i) => {
          const piece = chess[i],
            token = board[i];
          return (
            <span
              key={i}
              className={`position-cell ${(Math.floor(i / size) + (i % size)) % 2 ? 'square-dark' : 'square-light'}`}
            >
              {game === 'chess'
                ? piece && (
                    <ChessPiece
                      type={piece.toLowerCase() as PieceSymbol}
                      color={piece === piece.toUpperCase() ? 'w' : 'b'}
                    />
                  )
                : token !== 0 && <BoardPiece game={game} piece={token} />}
            </span>
          );
        })}
      </div>
    </div>
  );
}
