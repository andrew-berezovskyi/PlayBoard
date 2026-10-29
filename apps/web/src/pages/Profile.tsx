import { PlayerAvatar, RegionFlag } from '../identity';
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { StatBadges } from '../ProductUI';
import { Icon } from '../components';
import { EmptyState } from '../ui';
import { api, ApiError } from '../api';
import { RecentGames, type RecentMatch } from '../RecentGames';
import type { Profile as Data } from '../profile-types';
import { useSession } from '../session';
import { gameCatalog } from '../../../../packages/shared/src/contracts';

type Friend = { username: string; name: string; status: string };
type Tab = 'overview' | 'games' | 'saved' | 'stats' | 'friends' | 'awards';
function RatingCards({ profile }: { profile: Data }) {
  const { t } = useTranslation();
  return (
    <div className="profile-rating-cards">
      {gameCatalog.map(({ id }) => {
        const rating =
          profile.ratings.find((entry) => entry.pool === (id === 'chess' ? 'chess:rapid' : id)) ??
          profile.ratings.find((entry) => entry.pool.split(':')[0] === id);
        const history = rating
          ? profile.ratingHistory
              .filter((entry) => entry.pool === rating.pool)
              .slice()
              .reverse()
          : [];
        const values = history.length
          ? [history[0].before_rating, ...history.map((entry) => entry.after_rating)]
          : [];
        const low = Math.min(...values),
          high = Math.max(...values);
        const points = values
          .map(
            (value, index) =>
              `${(index / Math.max(1, values.length - 1)) * 200},${42 - ((value - low) / Math.max(20, high - low)) * 32}`,
          )
          .join(' ');
        return (
          <article className="profile-rating-card" key={id}>
            <div>
              <span className="profile-rating-icon">
                <Icon name={id === 'chess' ? 'chess' : id === 'wayline' ? 'wayline' : 'games'} />
              </span>
              <div>
                <h2>{t(`games.${id}`)}</h2>
                <strong>{rating ? Math.round(rating.rating) : '—'}</strong>
              </div>
            </div>
            {history.length ? (
              <svg
                className="rating-sparkline"
                viewBox="0 0 200 48"
                role="img"
                aria-label={t('refine.ratingTrend')}
              >
                <polyline
                  points={points}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            ) : (
              <p>{t('refine.noRating')}</p>
            )}
          </article>
        );
      })}
    </div>
  );
}

export default function Profile() {
  const { username } = useParams(),
    { user, loading, error: sessionError, refresh } = useSession(),
    { t, i18n } = useTranslation();
  const [search, setSearch] = useSearchParams();
  const [expandedHistory, setExpandedHistory] = useState(false);
  const [historyPreviewLimit, setHistoryPreviewLimit] = useState(3);
  const own = !!user && (!username || username === user.username);
  const [profile, setProfile] = useState<Data | null>(null),
    [recent, setRecent] = useState<RecentMatch[]>([]),
    [saved, setSaved] = useState<RecentMatch[]>([]),
    [friends, setFriends] = useState<Friend[]>([]);
  const [error, setError] = useState(''),
    [dataError, setDataError] = useState(false),
    [loadingProfile, setLoading] = useState(true),
    [revision, setRevision] = useState(0);
  const tabs: Tab[] = own
    ? ['overview', 'games', 'saved', 'stats', 'friends', 'awards']
    : ['overview', 'games', 'stats', 'friends', 'awards'];
  const requestedTab = search.get('tab') as Tab;
  const tab: Tab = tabs.includes(requestedTab) ? requestedTab : 'overview';
  const retry = () => setRevision((value) => value + 1);
  useEffect(() => {
    if (loading) return;
    let active = true;
    async function load() {
      const results = await Promise.allSettled([
        api<{ profile: Data | null }>(
          username ? `/platform/profile/${encodeURIComponent(username)}` : '/platform/profile',
        ),
        own
          ? api<{ matches: RecentMatch[] }>('/platform/recent')
          : Promise.resolve({ matches: [] }),
        own ? api<{ matches: RecentMatch[] }>('/platform/saved') : Promise.resolve({ matches: [] }),
        own ? api<{ friends: Friend[] }>('/platform/friends') : Promise.resolve({ friends: [] }),
      ]);
      if (!active) return;
      const [p, r, s, f] = results;
      if (p.status === 'fulfilled') {
        setProfile(p.value.profile);
        setError('');
      } else setError(p.reason instanceof ApiError ? p.reason.code : 'UNKNOWN');
      if (r.status === 'fulfilled') setRecent(r.value.matches);
      if (s.status === 'fulfilled') setSaved(s.value.matches);
      if (f.status === 'fulfilled')
        setFriends(f.value.friends.filter((friend) => friend.status === 'accepted'));
      setDataError([r, s, f].some((result) => result.status === 'rejected'));
      setLoading(false);
    }
    void load();
    return () => {
      active = false;
    };
  }, [username, own, loading, revision, user]);

  useEffect(() => {
    if (tab !== 'overview' || expandedHistory || !profile) return;
    const aside = document.querySelector<HTMLElement>('.profile-aside'),
      history = document.querySelector<HTMLElement>('.profile-history');
    if (!aside || !history) return;
    const resize = () => {
      if (innerWidth <= 1200) {
        setHistoryPreviewLimit(3);
        return;
      }
      const rows = Array.from(history.querySelectorAll<HTMLElement>('tbody tr'));
      if (!rows.length) return;
      const rowHeight = rows[0].getBoundingClientRect().height;
      if (!rowHeight) return;
      const overhead =
        history.getBoundingClientRect().height -
        rows.reduce((sum, row) => sum + row.getBoundingClientRect().height, 0);
      const available =
        aside.getBoundingClientRect().bottom - history.getBoundingClientRect().top - overhead;
      setHistoryPreviewLimit(Math.max(1, Math.min(3, Math.floor(available / rowHeight))));
    };
    const observer = new ResizeObserver(resize);
    observer.observe(aside);
    observer.observe(history);
    window.addEventListener('resize', resize);
    resize();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, [tab, expandedHistory, profile]);

  if (loading || loadingProfile) return <p role="status">{t('common.loading')}</p>;
  if (sessionError)
    return (
      <div className="notice error">
        <p>{t('account.sessionError')}</p>
        <button className="button" onClick={() => void refresh()}>
          {t('common.retry')}
        </button>
      </div>
    );
  if (error)
    return (
      <div className="empty-page">
        <h1>
          {t(
            error === 'PRIVATE_PROFILE'
              ? 'product.privateProfile'
              : error === 'NOT_FOUND'
                ? 'product.notFound'
                : 'polish.error',
          )}
        </h1>
        {!['PRIVATE_PROFILE', 'NOT_FOUND'].includes(error) && (
          <button className="button" onClick={retry}>
            {t('common.retry')}
          </button>
        )}
      </div>
    );
  if (!profile)
    return (
      <section className="guest-profile-card">
        <span className="guest-profile-icon">
          <Icon name="user" />
        </span>
        <h1>{t('product.guestProfile')}</h1>
        <p>{t('refine.guestNote')}</p>
        <div className="guest-profile-actions">
          <Link className="button primary" to="/register">
            {t('auth.register')}
          </Link>
          <Link className="button secondary" to="/login">
            {t('nav.login')}
          </Link>
          <Link className="button secondary" to="/games">
            {t('product.play')}
          </Link>
        </div>
      </section>
    );
  const activeMatches = recent.filter((match) => match.status !== 'finished'),
    finished = recent.filter((match) => match.status === 'finished');
  const history = (
    <section className="profile-section profile-history">
      <div className="profile-section-heading">
        <h2>{t('refine.history')}</h2>
        <span>{profile.stats.games}</span>
      </div>
      {own ? (
        <RecentGames
          matches={finished}
          limit={tab === 'overview' && !expandedHistory ? historyPreviewLimit : 20}
          variant="table"
          onSavedChange={retry}
        />
      ) : (
        <div className="public-match-history">
          {profile.history
            .slice(0, tab === 'overview' && !expandedHistory ? 3 : 20)
            .map((match) => (
              <div key={match.match_id}>
                <span>{t(`games.${match.game}`)}</span>
                <strong>
                  {t(
                    match.score === 1
                      ? 'product.wins'
                      : match.score === 0
                        ? 'product.losses'
                        : 'product.draws',
                  )}
                </strong>
                <time dateTime={match.created_at}>
                  {new Intl.DateTimeFormat(i18n.language, { dateStyle: 'short' }).format(
                    new Date(match.created_at),
                  )}
                </time>
              </div>
            ))}
          {!profile.history.length && <EmptyState title={t('product.noGames')} />}
        </div>
      )}
      {tab === 'overview' &&
        (own ? finished.length : profile.history.length) > historyPreviewLimit && (
          <button
            className="button secondary profile-more"
            aria-expanded={expandedHistory}
            onClick={() => setExpandedHistory((v) => !v)}
          >
            {t(expandedHistory ? 'personal.less' : 'personal.more')}
          </button>
        )}
      {own && <p className="history-retention-note">{t('refine.retention')}</p>}
    </section>
  );
  const friendList = (
    <>
      <div className="profile-section-heading">
        <h2>{t('product.friends')}</h2>
        <span>{profile.friendCount}</span>
      </div>
      {own && friends.length > 0 && (
        <div className="profile-friend-list">
          {friends.map((friend) => (
            <Link to={`/profile/${encodeURIComponent(friend.username)}`} key={friend.username}>
              <span className="sidebar-avatar">
                {(friend.name || friend.username).slice(0, 1).toUpperCase()}
              </span>
              <span>{friend.name || friend.username}</span>
              <Icon name="arrow" />
            </Link>
          ))}
        </div>
      )}
      {own && (
        <Link className="button secondary" to="/friends">
          <Icon name="friends" />
          {t('homeHub.allFriends', { defaultValue: t('product.friends') })}
        </Link>
      )}
    </>
  );
  return (
    <div className="player-profile">
      <header className="profile-cover">
        <div className={`profile-portrait avatar-${profile.avatar}`} aria-hidden="true">
          <PlayerAvatar name={profile.displayName || profile.username} url={profile.avatarUrl} />
        </div>
        <div className="profile-intro">
          <h1>
            {profile.displayName || profile.username} <RegionFlag country={profile.country} />
          </h1>
          <p className="profile-handle">@{profile.username}</p>
          {profile.bio && <p className="profile-bio">{profile.bio}</p>}
          <div className="profile-meta">
            <span>
              <Icon name="clock" />
              {t('refine.joined')}{' '}
              {new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(
                new Date(profile.createdAt),
              )}
            </span>
            <span>
              <Icon name="friends" />
              {profile.friendCount} {t('product.friends')}
            </span>
          </div>
        </div>
        {own && (
          <Link className="button secondary profile-edit" to="/settings">
            <Icon name="settings" />
            {t('refine.edit')}
          </Link>
        )}
      </header>
      <div className="profile-tab-scroll">
        <div className="profile-tabs" role="tablist" aria-label={t('refine.details')}>
          {tabs.map((value) => (
            <button
              role="tab"
              key={value}
              id={`profile-tab-${value}`}
              aria-selected={tab === value}
              aria-controls="profile-panel"
              tabIndex={tab === value ? 0 : -1}
              onClick={() => setSearch(value === 'overview' ? {} : { tab: value })}
              onKeyDown={(event) => {
                if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
                event.preventDefault();
                const index = tabs.indexOf(value);
                const next =
                  event.key === 'Home'
                    ? tabs[0]
                    : event.key === 'End'
                      ? tabs.at(-1)!
                      : tabs[
                          (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) %
                            tabs.length
                        ];
                setSearch(next === 'overview' ? {} : { tab: next });
                document.getElementById(`profile-tab-${next}`)?.focus();
              }}
            >
              <Icon
                name={
                  value === 'saved'
                    ? 'bookmark'
                    : value === 'stats'
                      ? 'rating'
                      : value === 'friends'
                        ? 'friends'
                        : value === 'awards'
                          ? 'award'
                          : value === 'games'
                            ? 'history'
                            : 'user'
                }
              />
              {t(`refine.${value}`)}
              {value === 'saved' && <span>{saved.length}/10</span>}
            </button>
          ))}
        </div>
      </div>
      {dataError && (
        <div className="notice error" role="alert">
          {t('polish.error')}{' '}
          <button className="button compact" onClick={retry}>
            {t('common.retry')}
          </button>
        </div>
      )}
      <div className="profile-columns">
        <div
          id="profile-panel"
          role="tabpanel"
          aria-labelledby={`profile-tab-${tab}`}
          className="profile-main"
        >
          {tab === 'overview' && (
            <>
              <RatingCards profile={profile} />
              {own && (
                <section className="profile-section">
                  <div className="profile-section-heading">
                    <h2>{t('refine.active')}</h2>
                    <span>{activeMatches.length}</span>
                  </div>
                  {activeMatches.length ? (
                    <RecentGames matches={activeMatches} />
                  ) : (
                    <div className="profile-inline-empty">
                      <span>{t('refine.noActive')}</span>
                      <Link className="button compact secondary" to="/games">
                        {t('product.play')}
                        <Icon name="arrow" />
                      </Link>
                    </div>
                  )}
                </section>
              )}
              {history}
            </>
          )}
          {tab === 'games' && history}
          {tab === 'saved' && own && (
            <section className="profile-section profile-saved">
              <div className="profile-section-heading">
                <h2>
                  <Icon name="bookmark" />
                  {t('refine.saved')}
                </h2>
                <span>{saved.length}/10</span>
              </div>
              <p>{t('refine.savedNote')}</p>
              {saved.length ? (
                <RecentGames matches={saved} variant="table" limit={10} onSavedChange={retry} />
              ) : (
                <EmptyState icon={<Icon name="bookmark" />} title={t('refine.savedEmpty')}>
                  {t('refine.savedEmptyNote')}
                </EmptyState>
              )}
            </section>
          )}
          {tab === 'stats' && (
            <>
              <div className="stat-grid">
                {(['games', 'wins', 'draws', 'losses'] as const).map((key) => (
                  <div className="stat-item" key={key}>
                    <Icon
                      name={
                        key === 'games'
                          ? 'games'
                          : key === 'wins'
                            ? 'trophy'
                            : key === 'draws'
                              ? 'draw'
                              : 'loss'
                      }
                    />
                    <strong>{profile.stats[key]}</strong>
                    <span>{t(`product.${key === 'games' ? 'gamesPlayed' : key}`)}</span>
                  </div>
                ))}
              </div>
              <RatingCards profile={profile} />
              <section className="profile-section">
                <h2>{t('product.activity')}</h2>
                <p>{profile.activity.length} / 90</p>
                <div className="activity-grid" aria-hidden="true">
                  {Array.from({ length: 90 }, (_, i) =>
                    new Date(Date.parse(`${profile.today}T00:00:00Z`) - (89 - i) * 86400000)
                      .toISOString()
                      .slice(0, 10),
                  ).map((day) => (
                    <span
                      key={day}
                      title={day}
                      className={`activity-day ${profile.activity.includes(day) ? 'active' : ''}`}
                    />
                  ))}
                </div>
              </section>
              <section className="profile-section">
                <h2>{t('product.tutorials')}</h2>
                <p>
                  {profile.lessons.length} {t('product.completed')}
                </p>
                <Link className="text-link" to="/learn">
                  {t('product.learn')}
                  <Icon name="arrow" />
                </Link>
              </section>
            </>
          )}
          {tab === 'friends' && <section className="profile-section">{friendList}</section>}
          {tab === 'awards' && (
            <section className="profile-section">
              <h2>{t('product.achievements')}</h2>
              <div className="profile-awards">
                {profile.achievements.map((award) => (
                  <div key={award.code}>
                    <Icon name="award" />
                    <span>{t(`product.${award.code}`)}</span>
                  </div>
                ))}
              </div>
              {!profile.achievements.length && (
                <EmptyState icon={<Icon name="award" />} title={t('polish.achievementsEmpty')} />
              )}
            </section>
          )}
        </div>
        <aside className="profile-aside">
          <section className="profile-section profile-season">
            <div className="profile-section-heading">
              <h2>
                <Icon name="trophy" />
                {t(`product.${profile.league}`)}
              </h2>
              <span>{profile.seasonPoints} XP</span>
            </div>
            <div className="home-level">
              <strong>
                {t('product.level')} {profile.level}
              </strong>
              <span>{profile.xp} XP</span>
            </div>
            <progress
              aria-label={t('product.level')}
              value={profile.xp - 100 * (profile.level - 1) ** 2}
              max={100 * (2 * profile.level - 1)}
            />
            <StatBadges streak={profile.streak} wins={profile.stats.wins} />
          </section>
          {own && (
            <Link className="profile-theme-link" to="/settings">
              <Icon name="settings" />
              <span>{t('refine.yourTheme')}</span>
              <Icon name="arrow" />
            </Link>
          )}
          <section className="profile-section">{friendList}</section>
          <section className="profile-section">
            <div className="profile-section-heading">
              <h2>{t('product.achievements')}</h2>
              <span>{profile.achievements.length}</span>
            </div>
            <div className="profile-awards compact">
              {profile.achievements.slice(0, 3).map((award) => (
                <div key={award.code}>
                  <Icon name="award" />
                  <span>{t(`product.${award.code}`)}</span>
                </div>
              ))}
            </div>
            {!profile.achievements.length && <p>{t('polish.achievementsEmpty')}</p>}
          </section>
          {own && user && !user.emailVerified && (
            <section className="profile-section">
              <h2>{t('account.emailStatus')}</h2>
              <p>{t('account.unverified')}</p>
              <button
                className="button secondary"
                onClick={() => {
                  void api('/auth/resend-verification', {}).catch(() => setDataError(true));
                }}
              >
                {t('auth.resend')}
              </button>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
