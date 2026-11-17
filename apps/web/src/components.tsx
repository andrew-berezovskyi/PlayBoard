import {
  House,
  ShoppingBag,
  Spade,
  LayoutGrid,
  CircleUserRound,
  ArrowRight,
  Sun,
  Moon,
  Menu,
  X,
  GraduationCap,
  Trophy,
  Users,
  Bell,
  Award,
  Flame,
  History,
  Play,
  Search,
  Settings,
  Lightbulb,
  Volume2,
  UserPlus,
  RotateCcw,
  Crown,
  Route,
  ChartNoAxesCombined,
  Clock,
  Share2,
  CircleMinus,
  Equal,
  Bookmark,
  BookmarkCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Bot,
  Zap,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { brand, type GameId } from '../../../packages/shared/src/contracts';
import { PokerArt } from './PokerArt';
import { ChessPiece } from './ChessPiece';
import type { PieceSymbol } from 'chess.js';
export function Logo() {
  return (
    <span className="logo">
      <img className="brand-mark" src="/brand-mark.svg" width="40" height="40" alt="" />
      <span>{brand.name}</span>
    </span>
  );
}
const icons = {
  home: House,
  shop: ShoppingBag,
  poker: Spade,
  games: LayoutGrid,
  user: CircleUserRound,
  arrow: ArrowRight,
  sun: Sun,
  moon: Moon,
  menu: Menu,
  close: X,
  learn: GraduationCap,
  trophy: Trophy,
  friends: Users,
  bell: Bell,
  award: Award,
  flame: Flame,
  history: History,
  play: Play,
  search: Search,
  settings: Settings,
  hint: Lightbulb,
  sound: Volume2,
  invite: UserPlus,
  rematch: RotateCcw,
  chess: Crown,
  wayline: Route,
  rating: ChartNoAxesCombined,
  clock: Clock,
  share: Share2,
  loss: CircleMinus,
  draw: Equal,
  bookmark: Bookmark,
  saved: BookmarkCheck,
  collapse: PanelLeftClose,
  expand: PanelLeftOpen,
  bot: Bot,
  bolt: Zap,
};
export function Icon({ name }: { name: keyof typeof icons }) {
  const Glyph = icons[name];
  return <Glyph className="ui-icon" size={20} strokeWidth={1.7} aria-hidden="true" />;
}
export function BoardArt({ game, large = false }: { game: GameId; large?: boolean }) {
  const { t } = useTranslation();
  const size = game === 'wayline' ? 5 : 8;
  return (
    <div
      className={`board-art ${game} ${large ? 'large' : ''}`}
      role="img"
      aria-label={t('games.preview')}
    >
      <div
        className="art-board"
        style={{
          gridTemplateColumns: `repeat(${size},minmax(0,1fr))`,
          gridTemplateRows: `repeat(${size},minmax(0,1fr))`,
        }}
      >
        {Array.from({ length: size * size }, (_, i) => {
          const row = Math.floor(i / size),
            col = i % size,
            dark = (row + col) % 2 === 1;
          let piece = '';
          if (game === 'chess') {
            const rows = ['rnbqkbnr', 'pppppppp', '', '', '', '', 'pppppppp', 'rnbqkbnr'];
            piece = rows[row]?.[col] ?? '';
          }
          if (game === 'checkers' && dark && (row < 3 || row > 4)) piece = '●';
          if (game === 'wayline' && (row === 0 || row === 4)) piece = col === 2 ? '◆' : '●';
          return (
            <span
              key={i}
              className={`art-cell ${dark ? 'square-dark' : 'square-light'} ${row < size / 2 ? 'far' : 'near'}`}
            >
              {game === 'chess' && piece ? (
                <ChessPiece type={piece as PieceSymbol} color={row < 4 ? 'b' : 'w'} />
              ) : (
                piece
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
}
export function GameCard({ game }: { game: GameId | 'poker' }) {
  const { t } = useTranslation();
  const label = t(`games.${game}`);
  const play = `/games/${game}`;
  const learn = game === 'poker' ? '/learn/poker' : `/learn/${game}/course`;
  return (
    <article className={`game-card card-${game}`}>
      <Link
        className={game === 'poker' ? 'card-art-link poker-art' : 'card-art-link'}
        to={play}
        aria-label={`${label} — ${t('common.details')}`}
      >
        {game === 'poker' ? <PokerArt /> : <BoardArt game={game} />}
      </Link>
      <div className="card-body">
        <h2>{label}</h2>
        <div className="game-card-actions">
          <Link className="button primary" to={play}>
            <Icon name="play" />
            {t('product.play')}
          </Link>
          <Link className="button secondary" to={learn}>
            <Icon name="learn" />
            {t('polish.learn')}
          </Link>
        </div>
      </div>
    </article>
  );
}
