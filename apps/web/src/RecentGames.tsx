import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Icon } from './components';
import { EmptyState } from './ui';
import { MatchSaveButton } from './MatchSaveButton';
export type RecentMatch = {
  saved?: boolean;
  id: string;
  game: string;
  status: 'waiting' | 'active' | 'finished';
  created_at: string;
  updated_at: string;
  time_control: string;
  difficulty: string;
  ranked: boolean;
  bot: boolean;
  your_side: 'w' | 'b';
  opponent: string | null;
  move_count: number;
  result: { winner: 'first' | 'second' | null; reason: string } | null;
};
function matchStatus(m: RecentMatch) {
  const winner = m.result?.winner;
  return m.status !== 'finished'
    ? m.status
    : !m.result
      ? 'finished'
      : winner === null
        ? 'draw'
        : winner === (m.your_side === 'w' ? 'first' : 'second')
          ? 'victory'
          : 'defeat';
}
export function RecentGames({
  matches,
  limit = 6,
  variant = 'list',
  onSavedChange,
}: {
  matches: RecentMatch[];
  limit?: number;
  variant?: 'list' | 'table';
  onSavedChange?: () => void;
}) {
  const { t, i18n } = useTranslation();
  if (!matches.length)
    return (
      <EmptyState
        icon={<Icon name="history" />}
        title={t('polish.noRecent')}
        action={
          <Link className="button" to="/games">
            {t('product.play')}
          </Link>
        }
      >
        {t('polish.noRecentNote')}
      </EmptyState>
    );
  if (variant === 'table')
    return (
      <div
        className="home-history-scroll"
        role="region"
        aria-label={t('homeHub.history')}
        tabIndex={0}
      >
        <table className="home-history-table">
          <caption className="sr-only">{t('homeHub.history')}</caption>
          <thead>
            <tr>
              {['players', 'result', 'moves', 'date', 'action'].map((key) => (
                <th scope="col" key={key}>
                  {t(`homeHub.${key}`)}
                </th>
              ))}
              <th scope="col">
                <span className="sr-only">{t('refine.saved')}</span>
                <Icon name="bookmark" />
              </th>
            </tr>
          </thead>
          <tbody>
            {matches.slice(0, limit).map((m) => {
              const status = matchStatus(m);
              return (
                <tr className="match-row" key={m.id}>
                  <td>
                    <div className="home-history-player">
                      <span className="match-icon">
                        <Icon
                          name={
                            m.game === 'poker'
                              ? 'poker'
                              : m.game === 'chess'
                                ? 'chess'
                                : m.game === 'checkers'
                                  ? 'games'
                                  : 'wayline'
                          }
                        />
                      </span>
                      <div>
                        <strong>
                          {t(`games.${m.game}`)}{' '}
                          <span>
                            · {m.time_control === 'none' ? t('chess.none') : m.time_control}
                          </span>
                        </strong>
                        <span>
                          {m.bot
                            ? `${t('polish.bot')} · ${t(`chess.${m.difficulty}`)}`
                            : m.opponent === 'Guest'
                              ? t('polish.guest')
                              : (m.opponent ?? t('polish.waiting'))}
                        </span>
                        <small>{t(m.ranked ? 'product.ranked' : 'polish.unrated')}</small>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className={`match-status status-${status}`}>{t(`polish.${status}`)}</span>
                  </td>
                  <td>
                    <span aria-label={t('polish.moves', { count: m.move_count ?? 0 })}>
                      {m.move_count ?? 0}
                    </span>
                  </td>
                  <td>
                    <time dateTime={m.updated_at ?? m.created_at}>
                      {new Intl.DateTimeFormat(i18n.language, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      }).format(new Date(m.updated_at ?? m.created_at))}
                    </time>
                  </td>
                  <td>
                    <Link
                      className="button compact"
                      to={m.game === 'poker' ? '/poker/' + m.id : `/play/${m.game}/${m.id}`}
                    >
                      {t(m.status === 'finished' ? 'polish.view' : 'polish.continue')}
                      <Icon name="arrow" />
                    </Link>
                  </td>
                  <td>
                    {m.game !== 'poker' && (
                      <MatchSaveButton
                        key={`${m.id}-${!!m.saved}`}
                        match={m}
                        onChange={onSavedChange}
                      />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  return (
    <div className="match-list">
      {matches.slice(0, limit).map((m) => {
        const status = matchStatus(m);
        return (
          <article className="match-row" key={m.id}>
            <span className="match-icon">
              <Icon
                name={
                  m.game === 'poker'
                    ? 'poker'
                    : m.game === 'chess'
                      ? 'chess'
                      : m.game === 'checkers'
                        ? 'games'
                        : 'wayline'
                }
              />
            </span>
            <div className="match-summary">
              <h3>
                {t(`games.${m.game}`)}{' '}
                <span>· {m.time_control === 'none' ? t('chess.none') : m.time_control}</span>
              </h3>
              <p>
                {m.bot
                  ? `${t('polish.bot')} · ${t(`chess.${m.difficulty}`)}`
                  : m.opponent === 'Guest'
                    ? t('polish.guest')
                    : (m.opponent ?? t('polish.waiting'))}
              </p>
              <div className="match-meta">
                <span className={`match-status status-${status}`}>{t(`polish.${status}`)}</span>
                <span>{t(m.ranked ? 'product.ranked' : 'polish.unrated')}</span>
                <span>{t('polish.moves', { count: m.move_count ?? 0 })}</span>
                <time dateTime={m.updated_at ?? m.created_at}>
                  {new Intl.DateTimeFormat(i18n.language, {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  }).format(new Date(m.updated_at ?? m.created_at))}
                </time>
              </div>
            </div>
            <Link
              className="button compact"
              to={m.game === 'poker' ? '/poker/' + m.id : `/play/${m.game}/${m.id}`}
            >
              {t(m.status === 'finished' ? 'polish.view' : 'polish.continue')}
              <Icon name="arrow" />
            </Link>
            {m.game !== 'poker' && (
              <MatchSaveButton key={`${m.id}-${!!m.saved}`} match={m} onChange={onSavedChange} />
            )}
          </article>
        );
      })}
    </div>
  );
}
