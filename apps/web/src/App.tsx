import { updateMetadata } from './metadata';
import { useAppearance } from './Appearance';
import { PlayerAvatar } from './identity';
import { ActionMenu, MenuItem, MenuLabel, MenuSeparator } from './ui';
import { lazy, Suspense, useEffect, useState, Component, type ReactNode } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Logo, Icon } from './components';
import { useSession } from './session';
import { CountryFlag } from './CountryFlag';
import i18n from './i18n';
import Home from './pages/Home';
const Games = lazy(() => import('./pages/Games'));

const NotFound = lazy(() => import('./pages/Games').then((m) => ({ default: m.NotFound })));
const Auth = lazy(() => import('./pages/Auth'));
const Account = lazy(() => import('./pages/Profile'));
const Settings = lazy(() => import('./pages/Settings'));
const BoardLobby = lazy(() => import('./pages/BoardLobby'));
const JoinBoard = lazy(() => import('./pages/BoardLobby').then((m) => ({ default: m.JoinBoard })));
const BoardPlay = lazy(() => import('./pages/BoardPlay'));
const Learning = lazy(() => import('./pages/Learning'));
const Course = lazy(() => import('./pages/Course'));
const Tactics = lazy(() => import('./pages/Tactics'));
const Friends = lazy(() => import('./pages/Community').then((m) => ({ default: m.Friends })));
const Leaderboards = lazy(() =>
  import('./pages/Community').then((m) => ({ default: m.Leaderboards })),
);
const Notifications = lazy(() =>
  import('./pages/Community').then((m) => ({ default: m.Notifications })),
);
const ChessLobby = lazy(() => import('./pages/ChessLobby'));
const JoinChess = lazy(() => import('./pages/ChessLobby').then((m) => ({ default: m.JoinChess })));
const ChessPlay = lazy(() => import('./pages/ChessPlay'));
class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div role="alert" className="notice error">
        <p>{i18n.t('common.error')}</p>
        <button className="button" onClick={() => window.location.reload()}>
          {i18n.t('common.retry')}
        </button>
      </div>
    ) : (
      this.props.children
    );
  }
}
export default function App() {
  const { t } = useTranslation();
  const { user } = useSession();
  const location = useLocation();
  const [menu, setMenu] = useState(false),
    [online, setOnline] = useState(navigator.onLine);
  const { profile: appearanceProfile } = useAppearance();
  const [compact, setCompact] = useState(() => {
    try {
      return localStorage.getItem('playboard-compact-sidebar') === '1';
    } catch {
      return false;
    }
  });
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('plyvra-theme') ?? 'dark';
    } catch {
      return 'dark';
    }
  });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('plyvra-theme', theme);
    } catch {
      /* storage denied */
    }
  }, [theme]);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
    const path = location.pathname;
    const title = path.startsWith('/games')
      ? 'nav.games'
      : path.startsWith('/learn')
        ? 'product.learn'
        : path.startsWith('/leaderboards')
          ? 'product.leaderboards'
          : path.startsWith('/friends')
            ? 'product.friends'
            : path.startsWith('/notifications')
              ? 'product.notifications'
              : path.startsWith('/settings')
                ? 'product.settings'
                : path.startsWith('/account') || path.startsWith('/profile')
                  ? 'nav.account'
                  : path.startsWith('/play')
                    ? 'product.play'
                    : path === '/login'
                      ? 'nav.login'
                      : path === '/register'
                        ? 'auth.register'
                        : 'nav.home';
    document.title = `Playboard · ${t(title)}`;
    updateMetadata(path, i18n.language);
  }, [location.pathname, t]);
  useEffect(() => {
    if (!menu) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenu(false);
        document.querySelector<HTMLButtonElement>('.mobile-menu')?.focus();
      }
      if (e.key === 'Tab') {
        const items = Array.from(
          document.querySelectorAll<HTMLElement>('.sidebar a,.sidebar button'),
        ).filter((item) => item.getClientRects().length > 0);
        const first = items[0],
          last = items.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.querySelector<HTMLElement>('.sidebar a')?.focus();
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [menu]);
  return (
    <ErrorBoundary>
      <a className="skip-link" href="#main">
        {t('nav.skip')}
      </a>
      <div className={`app-shell ${compact ? 'is-compact' : ''}`}>
        <aside className={`sidebar ${menu ? 'is-open' : ''}`} id="site-navigation">
          <button
            className="icon-button sidebar-close"
            aria-label={t('nav.close')}
            onClick={() => {
              setMenu(false);
              document.querySelector<HTMLButtonElement>('.mobile-menu')?.focus();
            }}
          >
            <Icon name="close" />
          </button>
          <Link
            className="sidebar-brand"
            to="/"
            onClick={() => setMenu(false)}
            aria-label="Playboard"
            title={t('nav.home')}
          >
            <Logo />
          </Link>

          <nav aria-label={t('nav.menu')}>
            <NavLink
              className="nav-play"
              to="/games"
              onClick={() => setMenu(false)}
              title={t('nav.games')}
              aria-label={t('nav.games')}
            >
              <Icon name="play" />
              <span className="sidebar-label">{t('nav.games')}</span>
            </NavLink>
            <NavLink
              to="/learn"
              onClick={() => setMenu(false)}
              aria-label={t('product.learn')}
              title={t('product.learn')}
            >
              <Icon name="learn" />
              <span className="sidebar-label">{t('product.learn')}</span>
            </NavLink>
            <NavLink
              to="/leaderboards"
              onClick={() => setMenu(false)}
              aria-label={t('product.leaderboards')}
              title={t('product.leaderboards')}
            >
              <Icon name="trophy" />
              <span className="sidebar-label">{t('product.leaderboards')}</span>
            </NavLink>
            <NavLink
              to="/friends"
              onClick={() => setMenu(false)}
              aria-label={t('product.friends')}
              title={t('product.friends')}
            >
              <Icon name="friends" />
              <span className="sidebar-label">{t('product.friends')}</span>
            </NavLink>
          </nav>
          <div className="sidebar-footer">
            <NavLink
              className="sidebar-account"
              to="/account"
              aria-label={t('nav.account')}
              title={t('nav.account')}
              onClick={() => setMenu(false)}
            >
              <span className="sidebar-avatar" aria-hidden="true">
                {user ? (
                  <PlayerAvatar
                    key={appearanceProfile?.avatarUrl}
                    name={user.username}
                    url={appearanceProfile?.avatarUrl}
                  />
                ) : (
                  <Icon name="user" />
                )}
              </span>
              <span className="sidebar-label">
                <strong>{user?.username ?? t('polish.guest')}</strong>
                <small>{t('nav.account')}</small>
              </span>
            </NavLink>
            <div className="sidebar-utilities">
              <Link
                className="icon-button"
                to="/friends"
                aria-label={t('product.friends')}
                title={t('product.friends')}
                onClick={() => setMenu(false)}
              >
                <Icon name="friends" />
              </Link>
              <Link
                className="icon-button"
                to="/account?tab=saved"
                aria-label={t('refine.saved')}
                title={t('refine.saved')}
                onClick={() => setMenu(false)}
              >
                <Icon name="bookmark" />
              </Link>
              <Link
                className="icon-button"
                to="/settings"
                aria-label={t('product.settings')}
                title={t('product.settings')}
                onClick={() => setMenu(false)}
              >
                <Icon name="settings" />
              </Link>
            </div>
            <button
              className="sidebar-toggle"
              aria-label={t(compact ? 'refine.expand' : 'refine.collapse')}
              title={t(compact ? 'refine.expand' : 'refine.collapse')}
              onClick={() => {
                const next = !compact;
                setCompact(next);
                try {
                  localStorage.setItem('playboard-compact-sidebar', next ? '1' : '0');
                } catch {
                  /* optional preference */
                }
              }}
            >
              <Icon name={compact ? 'expand' : 'collapse'} />
              <span className="sidebar-label">{t('refine.collapse')}</span>
            </button>
          </div>
        </aside>
        {menu && (
          <button
            className="nav-backdrop"
            aria-label={t('nav.close')}
            onClick={() => setMenu(false)}
          />
        )}
        <div className="main-shell">
          <header className="topbar">
            <button
              className="icon-button mobile-menu"
              onClick={() => setMenu(!menu)}
              aria-expanded={menu}
              aria-controls="site-navigation"
              aria-label={t(menu ? 'nav.close' : 'nav.menu')}
            >
              <Icon name={menu ? 'close' : 'menu'} />
            </button>
            <div className="topbar-actions">
              <button
                className="language-button"
                aria-label={i18n.language === 'uk' ? 'Switch to English' : 'Switch to Ukrainian'}
                title={i18n.language === 'uk' ? 'Switch to English' : 'Switch to Ukrainian'}
                onClick={() => void i18n.changeLanguage(i18n.language === 'uk' ? 'en' : 'uk')}
              >
                <span key={i18n.language} className="flag-transition">
                  <CountryFlag language={i18n.language} />
                </span>
              </button>
              <button
                className="icon-button"
                aria-label={t('nav.theme')}
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              >
                <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
              </button>
              {user && (
                <Link
                  className="icon-button"
                  aria-label={t('product.notifications')}
                  to="/notifications"
                >
                  <Icon name="bell" />
                </Link>
              )}
              <ActionMenu
                label={t('product.profileMenu')}
                trigger={
                  <button className="profile-trigger" aria-label={t('product.profileMenu')}>
                    {user ? user.username.slice(0, 1).toUpperCase() : <Icon name="user" />}
                  </button>
                }
              >
                <MenuLabel className="menu-caption">{user?.username ?? t('chess.guest')}</MenuLabel>
                <MenuSeparator className="menu-separator" />
                <MenuItem asChild className="menu-item">
                  <Link to="/account">
                    <Icon name="user" />
                    {t('nav.account')}
                  </Link>
                </MenuItem>
                <MenuItem asChild className="menu-item">
                  <Link to="/settings">
                    <Icon name="settings" />
                    {t('product.settings')}
                  </Link>
                </MenuItem>
                {user && (
                  <MenuItem asChild className="menu-item">
                    <Link to="/notifications">
                      <Icon name="bell" />
                      {t('product.notifications')}
                    </Link>
                  </MenuItem>
                )}
                {!user && (
                  <MenuItem asChild className="menu-item">
                    <Link to="/register">
                      <Icon name="invite" />
                      {t('auth.register')}
                    </Link>
                  </MenuItem>
                )}
              </ActionMenu>
              {!user && (
                <Link className="button compact" to="/login">
                  {t('nav.login')}
                </Link>
              )}
            </div>
          </header>
          {!online && (
            <p className="offline-banner" role="status">
              {t('common.offline')}
            </p>
          )}
          <main id="main" tabIndex={-1} data-route={location.pathname}>
            <Suspense
              fallback={
                <div className="skeleton" role="status">
                  {t('common.loading')}
                </div>
              }
            >
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/games" element={<Games />} />

                <Route path="/games/chess" element={<ChessLobby />} />
                <Route path="/games/:gameId" element={<BoardLobby key={location.pathname} />} />
                <Route path="/join/chess" element={<JoinChess />} />
                <Route path="/join/:gameId" element={<JoinBoard />} />
                <Route
                  path="/play/:gameId/:matchId"
                  element={<BoardPlay key={location.pathname} />}
                />
                <Route
                  path="/play/chess/:matchId"
                  element={<ChessPlay key={location.pathname} />}
                />
                {['login', 'register', 'forgot-password', 'verify-email', 'reset-password'].map(
                  (route) => (
                    <Route key={route} path={`/${route}`} element={<Auth key={route} />} />
                  ),
                )}
                <Route
                  path="/account"
                  element={<Account key={`${location.pathname}:${user?.id ?? 'guest'}`} />}
                />
                <Route
                  path="/profile/:username"
                  element={<Account key={`${location.pathname}:${user?.id ?? 'guest'}`} />}
                />
                <Route path="/settings" element={<Settings />} />
                <Route path="/friends" element={<Friends />} />
                <Route path="/leaderboards" element={<Leaderboards />} />
                <Route path="/notifications" element={<Notifications />} />
                <Route path="/learn" element={<Learning key={location.pathname} />} />
                <Route path="/learn/:gameId/course" element={<Course key={location.pathname} />} />
                <Route
                  path="/learn/:gameId/tactics/:scenarioId"
                  element={<Tactics key={location.pathname} />}
                />
                <Route path="/learn/:gameId" element={<Learning key={location.pathname} />} />
                <Route
                  path="/learn/:gameId/:lessonId"
                  element={<Learning key={location.pathname} />}
                />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </main>
        </div>
      </div>
    </ErrorBoundary>
  );
}
