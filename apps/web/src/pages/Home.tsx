import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icon } from '../components';
import { EmptyState } from '../ui';
import { RecentGames, type RecentMatch } from '../RecentGames';
import { PositionPreview, type PreviewState } from '../PositionPreview';
import { StatBadges } from '../ProductUI';
import { api, ensurePlayer } from '../api';
import { useSession } from '../session';
import type { Profile } from '../profile-types';
import type { GameId } from '../../../../packages/shared/src/contracts';
import type { CreateChess } from '../../../../packages/shared/src/chess-contracts';

type LessonListing = {
  id: string;
  game: GameId;
  title: { uk: string; en: string };
  completed: boolean;
};
type LessonPreview = {
  id: string;
  game: GameId;
  state: PreviewState;
  title: { uk: string; en: string };
};
type Friend = { username: string; name: string; status: string };
type Invite = {
  id: string;
  kind: string;
  username: string;
  read: boolean;
  payload: { game?: string; invite?: string };
};
const games: GameId[] = ['chess', 'checkers', 'wayline'];
const controls = ['3+2', '5+0', '10+0'] as const;

export default function Home() {
  const { t, i18n } = useTranslation(),
    { user, loading } = useSession(),
    navigate = useNavigate();
  const [game, setGame] = useState<GameId>(() => {
    try {
      const stored = localStorage.getItem('playboard-quick-game');
      return games.includes(stored as GameId) ? (stored as GameId) : 'chess';
    } catch {
      return 'chess';
    }
  });
  const [time, setTime] = useState<CreateChess['timeControl']>('10+0');
  const [recent, setRecent] = useState<RecentMatch[]>([]),
    [profile, setProfile] = useState<Profile | null>(null);
  const [lessons, setLessons] = useState<LessonListing[]>([]),
    [daily, setDaily] = useState<LessonPreview | null>(null);
  const [lessonPreview, setLessonPreview] = useState<LessonPreview | null>(null);
  const [friends, setFriends] = useState<Friend[]>([]),
    [invites, setInvites] = useState<Invite[]>([]);
  const [failed, setFailed] = useState<string[]>([]),
    [fetching, setFetching] = useState(true);
  const [revision, setRevision] = useState(0),
    [busy, setBusy] = useState(false),
    [startError, setStartError] = useState(false);
  const lang = i18n.language === 'uk' ? 'uk' : 'en';
  const next = lessons.find((lesson) => lesson.game === game && !lesson.completed);
  const puzzle =
    lessons.find(
      (lesson) =>
        lesson.game === game &&
        /mate|defend|capture|chain|temple|win/.test(lesson.id) &&
        !lesson.completed,
    ) ??
    lessons.find((lesson) => lesson.game === game && !lesson.completed) ??
    lessons.find((lesson) => lesson.game === game);
  const [puzzlePreview, setPuzzlePreview] = useState<LessonPreview | null>(null);
  const nextId = next?.id,
    puzzleId = puzzle?.id;

  useEffect(() => {
    if (loading) return;
    let active = true;
    async function load() {
      setFetching(true);
      setRecent([]);
      setProfile(null);
      setFriends([]);
      setInvites([]);
      setDaily(null);
      setLessons([]);
      const keys = ['recent', 'daily', 'lessons', 'profile', 'friends', 'invites'];
      const results = await Promise.allSettled([
        ensurePlayer().then(() => api<{ matches: RecentMatch[] }>('/platform/recent')),
        api<{ lesson: string }>('/daily').then(({ lesson }) =>
          api<{ lesson: LessonPreview }>(`/learn/${lesson}`),
        ),
        api<{ lessons: LessonListing[] }>('/learn'),
        user ? api<{ profile: Profile }>('/platform/profile') : Promise.resolve({ profile: null }),
        user ? api<{ friends: Friend[] }>('/platform/friends') : Promise.resolve({ friends: [] }),
        user
          ? api<{ notifications: Invite[] }>('/platform/notifications')
          : Promise.resolve({ notifications: [] }),
      ]);
      if (!active) return;
      const [r, d, l, p, f, n] = results;
      if (r.status === 'fulfilled') setRecent(r.value.matches);
      if (d.status === 'fulfilled') setDaily(d.value.lesson);
      if (l.status === 'fulfilled') setLessons(l.value.lessons);
      if (p.status === 'fulfilled') setProfile(p.value.profile);
      if (f.status === 'fulfilled')
        setFriends(f.value.friends.filter((friend) => friend.status === 'accepted'));
      if (n.status === 'fulfilled')
        setInvites(
          n.value.notifications.filter((invite) => !invite.read && invite.kind === 'game_invite'),
        );
      setFailed(results.flatMap((result, i) => (result.status === 'rejected' ? [keys[i]] : [])));
      setFetching(false);
    }
    void load();
    return () => {
      active = false;
    };
  }, [user, loading, revision]);

  useEffect(() => {
    let active = true;
    if (nextId)
      void api<{ lesson: LessonPreview }>(`/learn/${nextId}`)
        .then(({ lesson }) => {
          if (active) setLessonPreview(lesson);
        })
        .catch(() => {});
    if (puzzleId)
      void api<{ lesson: LessonPreview }>(`/learn/${puzzleId}`)
        .then(({ lesson }) => {
          if (active) setPuzzlePreview(lesson);
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [nextId, puzzleId]);

  function selectGame(value: GameId) {
    setGame(value);
    try {
      localStorage.setItem('playboard-quick-game', value);
    } catch {
      /* optional preference */
    }
  }
  async function startBot() {
    if (busy) return;
    setBusy(true);
    setStartError(false);
    try {
      await ensurePlayer();
      const result = await api<{ match: { id: string } }>(
        game === 'chess' ? '/chess/matches' : '/board/matches',
        {
          ...(game === 'chess' ? {} : { game }),
          mode: 'bot',
          side: 'w',
          difficulty: 'intermediate',
          timeControl: time,
        },
      );
      navigate(`/play/${game}/${result.match.id}`);
    } catch {
      setStartError(true);
    } finally {
      setBusy(false);
    }
  }
  const lessonLink = next ? `/learn/${game}/${next.id}` : `/learn/${game}`;
  const puzzleLink = puzzle ? `/learn/${game}/${puzzle.id}` : `/learn/${game}`;
  const onlineLink = `/games/${game}?mode=online&time=${encodeURIComponent(time)}`;
  const failure = (section: string) =>
    failed.includes(section) ? (
      <p className="home-section-error" role="status">
        {t('homeHub.unavailable')}
      </p>
    ) : null;

  return (
    <div className="home-hub">
      <header className="home-identity">
        <Link className="home-player" to="/account" aria-label={t('homeHub.profile')}>
          <span className={`home-avatar avatar-${profile?.avatar ?? 'navy'}`} aria-hidden="true">
            {user ? (
              (profile?.displayName || user.username).slice(0, 1).toUpperCase()
            ) : (
              <Icon name="user" />
            )}
          </span>
          <div>
            <h1>{user ? profile?.displayName || user.username : t('homeHub.title')}</h1>
            <span>{user ? `@${user.username}` : t('homeHub.guest')}</span>
          </div>
        </Link>
        {profile ? (
          <div className="home-streak">
            <StatBadges streak={profile.streak} />
            <span>{t('homeHub.streak')}</span>
          </div>
        ) : (
          !user && (
            <Link className="text-link" to="/login">
              {t('nav.login')}
              <Icon name="arrow" />
            </Link>
          )
        )}
      </header>
      <div className="home-game-switch" role="group" aria-label={t('homeHub.chooseGame')}>
        {games.map((id) => (
          <button key={id} aria-pressed={id === game} onClick={() => selectGame(id)}>
            <Icon name={id === 'chess' ? 'chess' : id === 'wayline' ? 'wayline' : 'games'} />
            {t(`games.${id}`)}
          </button>
        ))}
      </div>
      {(failed.length > 0 || startError) && (
        <div className="notice error home-error" role="alert">
          <span>{t('polish.error')}</span>
          <button
            className="button compact"
            onClick={() => {
              setStartError(false);
              setRevision((r) => r + 1);
            }}
          >
            {t('homeHub.retry')}
          </button>
        </div>
      )}
      <section className="home-launchpad" aria-label={t('polish.quickPlay')}>
        <div className="home-quick quick-play">
          <h2>{t('homeHub.playOnline')}</h2>
          <div className="home-time-controls" role="group" aria-label={t('homeHub.time')}>
            {controls.map((control) => {
              const [minutes, seconds] = control.split('+').map(Number);
              return (
                <button
                  key={control}
                  aria-pressed={time === control}
                  aria-label={
                    seconds
                      ? t('homeHub.increment', { minutes, seconds })
                      : t('homeHub.minutes', { count: minutes })
                  }
                  onClick={() => setTime(control)}
                >
                  {seconds ? control : t('homeHub.minutes', { count: minutes })}
                </button>
              );
            })}
          </div>
          <Link className="button primary home-start" to={onlineLink}>
            <Icon name="play" />
            {t('homeHub.start')}
          </Link>
          <nav className="home-shortcuts" aria-label={t('polish.quickPlay')}>
            <Link to={onlineLink}>
              <Icon name="play" />
              {t('homeHub.playOnline')}
              <Icon name="arrow" />
            </Link>
            <Link to="/leaderboards">
              <Icon name="trophy" />
              {t('homeHub.ratings')}
              <Icon name="arrow" />
            </Link>
            <Link to={`/learn/${game}/course`}>
              <Icon name="learn" />
              {t('homeHub.coach')}
              <Icon name="arrow" />
            </Link>
            <Link to={`/games/${game}?mode=private&time=${encodeURIComponent(time)}`}>
              <Icon name="friends" />
              {t('homeHub.friend')}
              <Icon name="arrow" />
            </Link>
          </nav>
        </div>
        <article className="home-feature home-puzzle">
          <Link className="home-preview-link" to={puzzleLink} aria-label={t('homeHub.puzzles')}>
            <PositionPreview
              game={game}
              state={
                puzzlePreview && puzzlePreview.id === puzzleId ? puzzlePreview.state : undefined
              }
              label={t('homeHub.puzzle')}
            />
          </Link>
          <div className="home-feature-copy">
            <span className="home-feature-kicker">
              <Icon name="hint" />
              {t('homeHub.puzzles')}
            </span>
            <h2>{puzzle?.title[lang] ?? t('homeHub.noLesson')}</h2>
            <span className="home-card-note">{t(`games.${game}`)}</span>
            <Link className="button secondary" to={puzzleLink}>
              {t('homeHub.puzzles')}
              <Icon name="arrow" />
            </Link>
          </div>
        </article>
        <article className="home-feature home-lesson">
          <Link className="home-preview-link" to={lessonLink} aria-label={t('homeHub.nextLesson')}>
            <PositionPreview
              game={game}
              state={lessonPreview && lessonPreview.id === nextId ? lessonPreview.state : undefined}
              label={t('homeHub.lesson')}
            />
          </Link>
          <div className="home-feature-copy">
            <span className="home-feature-kicker">
              <Icon name="learn" />
              {t('homeHub.nextLesson')}
            </span>
            <h2>{next?.title[lang] ?? t('homeHub.allLearn')}</h2>
            <span className="home-card-note">{t(`games.${game}`)}</span>
            <Link className="button secondary" to={lessonLink}>
              {t('homeHub.nextLesson')}
              <Icon name="arrow" />
            </Link>
          </div>
        </article>
        <article className="home-feature home-bot">
          <div className="home-preview-link">
            <PositionPreview game={game} label={t('homeHub.bot')} />
          </div>
          <div className="home-feature-copy">
            <span className="home-feature-kicker">
              <Icon name="user" />
              {t('homeHub.bot')}
            </span>
            <h2>{t('homeHub.strength')}</h2>
            <span className="home-card-note">{t(`games.${game}`)}</span>
            <button className="button secondary" disabled={busy} onClick={() => void startBot()}>
              <Icon name="play" />
              {t(busy ? 'auth.working' : 'homeHub.bots')}
            </button>
          </div>
        </article>
      </section>
      <div className="home-content-grid">
        <div className="home-main-column">
          <section className="home-section home-history" aria-labelledby="home-history-title">
            <div className="home-section-heading">
              <h2 id="home-history-title">{t('homeHub.history')}</h2>
              <Link className="text-link" to="/account">
                {t('homeHub.allGames')}
                <Icon name="arrow" />
              </Link>
            </div>
            {failure('recent') ??
              (fetching ? (
                <p role="status">{t('common.loading')}</p>
              ) : (
                <RecentGames matches={recent} limit={10} variant="table" />
              ))}
          </section>
          <section className="home-section home-progress" aria-labelledby="home-progress-title">
            <div className="home-section-heading">
              <h2 id="home-progress-title">{t('homeHub.progress')}</h2>
              <Icon name="rating" />
            </div>
            {user ? (
              (failure('profile') ??
              (profile ? (
                <>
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
                  <div className="home-progress-details">
                    <StatBadges streak={profile.streak} wins={profile.stats.wins} />
                    <Link className="text-link" to="/account">
                      {t('polish.profile')}
                      <Icon name="arrow" />
                    </Link>
                  </div>
                </>
              ) : (
                <p role="status">{t('common.loading')}</p>
              )))
            ) : (
              <div className="home-register">
                <div>
                  <h3>{t('homeHub.register')}</h3>
                  <p>{t('homeHub.registerNote')}</p>
                </div>
                <Link className="button secondary" to="/register">
                  {t('auth.register')}
                  <Icon name="arrow" />
                </Link>
              </div>
            )}
          </section>
          {user && invites.length > 0 && (
            <section className="home-section">
              <div className="home-section-heading">
                <h2>{t('polish.invites')}</h2>
                <Link className="text-link" to="/notifications">
                  {t('polish.readAll')}
                </Link>
              </div>
              {invites.slice(0, 3).map((invite) => (
                <div className="home-invite" key={invite.id}>
                  <p>
                    {t('polish.notificationInvite', {
                      name: invite.username,
                      game: t(`games.${invite.payload.game}`),
                    })}
                  </p>
                  <Link
                    className="button compact"
                    to={`/join/${invite.payload.game}#${invite.payload.invite}`}
                  >
                    {t('product.open')}
                  </Link>
                </div>
              ))}
            </section>
          )}
        </div>
        <aside className="home-side-column" aria-label={t('homeHub.daily')}>
          <section className="home-section home-daily" aria-labelledby="home-daily-title">
            <div className="home-section-heading">
              <h2 id="home-daily-title">{t('homeHub.daily')}</h2>
              <Icon name="hint" />
            </div>
            {failure('daily') ??
              (daily ? (
                <>
                  <Link
                    to={`/learn/${daily.game}/${daily.id}?daily=1`}
                    aria-label={t('homeHub.dailyAction')}
                  >
                    <PositionPreview
                      game={daily.game}
                      state={daily.state}
                      label={daily.title[lang]}
                    />
                  </Link>
                  <h3>{daily.title[lang]}</h3>
                  <Link className="button primary" to={`/learn/${daily.game}/${daily.id}?daily=1`}>
                    {t('homeHub.dailyAction')}
                    <Icon name="arrow" />
                  </Link>
                </>
              ) : (
                <p role="status">{t('common.loading')}</p>
              ))}
          </section>
          <section className="home-section" aria-labelledby="home-friends-title">
            <div className="home-section-heading">
              <h2 id="home-friends-title">{t('homeHub.friends')}</h2>
              <Icon name="friends" />
            </div>
            {failure('friends') ??
              (friends.length ? (
                <ul className="home-friends">
                  {friends.slice(0, 4).map((friend) => (
                    <li key={friend.username}>
                      <Link to={`/profile/${encodeURIComponent(friend.username)}`}>
                        <span className="home-friend-avatar" aria-hidden="true">
                          {(friend.name || friend.username).slice(0, 1).toUpperCase()}
                        </span>
                        <span>{friend.name || friend.username}</span>
                        <Icon name="arrow" />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>{t('homeHub.friendsEmpty')}</p>
              ))}
            <Link className="button secondary" to="/friends">
              {t('homeHub.friend')}
              <Icon name="arrow" />
            </Link>
          </section>
          {user && (
            <section className="home-section" aria-labelledby="home-stats-title">
              <div className="home-section-heading">
                <h2 id="home-stats-title">{t('homeHub.stats')}</h2>
                <Icon name="rating" />
              </div>
              {failure('profile') ??
                (profile ? (
                  <>
                    <dl className="home-stats">
                      <div>
                        <dt>{t('homeHub.games')}</dt>
                        <dd>{profile.stats.games}</dd>
                      </div>
                      <div>
                        <dt>{t('homeHub.wins')}</dt>
                        <dd>{profile.stats.wins}</dd>
                      </div>
                      <div>
                        <dt>{t('homeHub.lessons')}</dt>
                        <dd>{profile.lessons.length}</dd>
                      </div>
                    </dl>
                    <div className="home-ratings">
                      {profile.ratings.length ? (
                        profile.ratings.map((rating) => (
                          <div key={rating.pool}>
                            <span>
                              {t(`games.${rating.pool.split(':')[0]}`)}{' '}
                              {rating.pool.includes(':') &&
                                `· ${t(`product.${rating.pool.split(':')[1]}`)}`}
                            </span>
                            <strong>{Math.round(rating.rating)}</strong>
                          </div>
                        ))
                      ) : (
                        <p>{t('homeHub.noRating')}</p>
                      )}
                    </div>
                  </>
                ) : (
                  <p role="status">{t('common.loading')}</p>
                ))}
            </section>
          )}
          {!user && (
            <Link className="home-browse" to="/games">
              <Icon name="games" />
              <span>{t('polish.discover')}</span>
              <Icon name="arrow" />
            </Link>
          )}
        </aside>
      </div>
      {failed.includes('lessons') && (
        <EmptyState
          title={t('homeHub.unavailable')}
          action={
            <Link className="button secondary" to="/learn">
              {t('homeHub.allLearn')}
            </Link>
          }
        />
      )}
    </div>
  );
}
