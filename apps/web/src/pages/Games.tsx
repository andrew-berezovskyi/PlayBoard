import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { gameCatalog } from '../../../../packages/shared/src/contracts';
import { GameCard } from '../components';
import { Icon } from '../components';
import { PositionPreview } from '../PositionPreview';
import { BoardCoordinates } from '../BoardCoordinates';
import { useSession } from '../session';
import type { GameId } from '../../../../packages/shared/src/contracts';
export default function Games() {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const { user } = useSession();
  const [selected, setSelected] = useState<GameId>('chess');
  const games = gameCatalog.filter((g) =>
    `${t(`games.${g.id}`)} ${g.id}`.toLowerCase().includes(search.toLowerCase()),
  );
  const showPoker = ['texas hold’em', 'poker', 'покер'].some((name) =>
    name.includes(search.trim().toLowerCase()),
  );
  return (
    <>
      <div className="play-hub">
        <section className="play-board-preview" aria-label={t('games.preview')}>
          <div className="play-player-bar">
            <span className="play-player-avatar">
              <Icon name="user" />
            </span>
            <span>{t('refine.opponent')}</span>
          </div>
          <div className="coordinate-frame">
            <BoardCoordinates size={selected === 'wayline' ? 5 : 8} />
            <PositionPreview game={selected} label={t(`games.${selected}`)} />
          </div>
          <div className="play-player-bar">
            <span className="play-player-avatar">
              {user ? user.username.slice(0, 1).toUpperCase() : <Icon name="user" />}
            </span>
            <span>{user?.username ?? t('polish.guest')}</span>
          </div>
        </section>
        <section className="play-options-panel" aria-labelledby="play-title">
          <h1 id="play-title">{t('product.play')}</h1>
          <div className="play-game-picker" role="group" aria-label={t('homeHub.chooseGame')}>
            {gameCatalog.map((game) => (
              <button
                key={game.id}
                aria-pressed={selected === game.id}
                onClick={() => setSelected(game.id)}
              >
                {t(`games.${game.id}`)}
              </button>
            ))}
            <Link className="button secondary" to="/games/poker">
              <Icon name="poker" />
              {t('games.poker')}
            </Link>
          </div>
          <div className="play-mode-links">
            {(
              [
                ['online', 'bolt', `/games/${selected}?mode=online`],
                ['bots', 'bot', `/games/${selected}?mode=bot`],
                ['coach', 'learn', `/learn/${selected}/course`],
                ['friend', 'friends', `/games/${selected}?mode=private`],
                ['rankings', 'trophy', '/leaderboards'],
                ['otherGames', 'games', '#game-library'],
              ] as const
            ).map(([key, icon, target]) =>
              target.startsWith('#') ? (
                <a className={`play-mode-link mode-${key}`} key={key} href={target}>
                  <Icon name={icon} />
                  <div>
                    <h2>{t(`refine.${key}`)}</h2>
                    <p>{t(`refine.${key}Note`)}</p>
                  </div>
                  <Icon name="arrow" />
                </a>
              ) : (
                <Link className={`play-mode-link mode-${key}`} to={target} key={key}>
                  <Icon name={icon} />
                  <div>
                    <h2>{t(`refine.${key}`)}</h2>
                    <p>{t(`refine.${key}Note`)}</p>
                  </div>
                  <Icon name="arrow" />
                </Link>
              ),
            )}
          </div>
          <div className="play-footer-links">
            <Link to="/account?tab=games">
              <Icon name="history" />
              {t('refine.history')}
            </Link>
            <Link to="/account?tab=saved">
              <Icon name="bookmark" />
              {t('refine.saved')}
            </Link>
          </div>
        </section>
      </div>
      <section className="play-library" id="game-library" aria-labelledby="game-library-title">
        <h2 id="game-library-title">{t('refine.library')}</h2>
        <div className="catalog-tools">
          <label className="search-label">
            <span>{t('common.search')}</span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('common.search')}
            />
          </label>
          <span className="count">
            {t('games.count', { count: games.length + Number(showPoker) })}
          </span>
        </div>
        <div className="game-grid">
          {games.map((game) => (
            <GameCard key={game.id} game={game} />
          ))}
          {showPoker && (
            <article className="game-card">
              <Link className="card-art-link poker-art" to="/games/poker">
                <Icon name="poker" />
              </Link>
              <div className="card-body">
                <h2>{t('games.poker')}</h2>
                <Link className="button primary" to="/games/poker">
                  {t('product.play')}
                </Link>
                <Link className="button secondary" to="/learn/poker">
                  {t('product.learn')}
                </Link>
              </div>
            </article>
          )}
        </div>
        {!games.length && !showPoker && <p className="notice">{t('games.none')}</p>}
      </section>
    </>
  );
}
export function NotFound() {
  const { t } = useTranslation();
  return (
    <div className="empty-page">
      <span className="display-code">404</span>
      <h1>{t('common.notFound')}</h1>
      <Link className="button primary" to="/">
        {t('common.goHome')}
      </Link>
    </div>
  );
}
