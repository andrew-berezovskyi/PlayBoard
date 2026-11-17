import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '../ProductUI';
import { Choice } from '../ui';
import { api, ApiError, ensurePlayer } from '../api';
import { useSession } from '../session';
import { useAppearance } from '../Appearance';
import { PlayerAvatar, regionName } from '../identity';
import { countryCodes } from '../../../../packages/shared/src/countries';
import {
  defaultPreferences,
  localPreferences,
  type Preferences,
  type Profile,
} from '../profile-types';
import { PositionPreview } from '../PositionPreview';
import { courseCopy } from '../../../../packages/shared/src/courses';
type Session = { id: string; created_at: string; expires_at: string; current: boolean };
export default function Settings() {
  const { t, i18n } = useTranslation(),
    { user, setUser } = useSession(),
    appearance = useAppearance(),
    navigate = useNavigate();
  const [section, setSection] = useState('profile'),
    [profile, setProfile] = useState<Profile | null>(null),
    [prefs, setPrefs] = useState(localPreferences),
    [sessions, setSessions] = useState<Session[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [deleting, setDeleting] = useState(false);
  useEffect(() => {
    let active = true;
    void api<{ profile: Profile | null }>('/platform/profile')
      .then((r) => {
        if (active) {
          setProfile(r.profile);
          setPrefs({ ...localPreferences(), ...r.profile?.settings?.preferences });
        }
      })
      .catch(() => {
        if (active) setError('UNKNOWN');
      });
    return () => {
      active = false;
    };
  }, [user]);
  useEffect(() => {
    if (user && section === 'security')
      void api<{ sessions: Session[] }>('/auth/sessions')
        .then((r) => setSessions(r.sessions))
        .catch(() => setError('UNKNOWN'));
  }, [user, section]);
  function change(p: Preferences) {
    setPrefs(p);
    appearance.preview(p);
  }
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await fn();
      setMessage(t('personal.saved'));
    } catch (e) {
      setError(e instanceof ApiError ? e.code : 'UNKNOWN');
    } finally {
      setBusy(false);
    }
  }
  async function upload(file: File | undefined, kind: 'avatar' | 'background') {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('PHOTO_TOO_LARGE');
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('INVALID_PHOTO');
      return;
    }
    await run(async () => {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = '';
      for (const b of bytes) binary += String.fromCharCode(b);
      const r = await api<{ url: string }>(
        `/platform/media/${kind}`,
        { image: btoa(binary) },
        30000,
      );
      setProfile((p) =>
        p ? { ...p, [kind === 'avatar' ? 'avatarUrl' : 'backgroundUrl']: r.url } : p,
      );
      appearance.reload(true);
    });
  }
  async function removePhoto(kind: 'avatar' | 'background') {
    await run(async () => {
      await api(`/platform/media/${kind}`, { remove: true });
      setProfile((p) =>
        p ? { ...p, [kind === 'avatar' ? 'avatarUrl' : 'backgroundUrl']: null } : p,
      );
      if (kind === 'background') change({ ...prefs, background: 'none' });
      appearance.reload(true);
    });
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await run(async () => {
      if (user && profile?.settings)
        await api('/platform/settings', {
          displayName: String(f.get('displayName') ?? profile.displayName),
          bio: String(f.get('bio') ?? profile.bio),
          avatar: String(f.get('avatar') ?? profile.avatar),
          country:
            f.get('country') === 'none' ? '' : String(f.get('country') ?? profile.country ?? ''),
          publicProfile: f.has('publicProfile'),
          showOnline: f.has('showOnline'),
          invitations: String(f.get('invitations') ?? 'friends'),
          timezone: String(f.get('timezone') ?? profile.settings.timezone),
          preferences: prefs,
        });
      try {
        localStorage.setItem('playboard-preferences', JSON.stringify(prefs));
      } catch {
        /* optional storage */
      }
      appearance.preview(prefs);
      appearance.reload();
    });
  }
  function uploadControl(kind: 'avatar' | 'background') {
    return (
      <div className="photo-controls">
        <label className="button secondary photo-upload">
          {t(kind === 'avatar' ? 'personal.upload' : 'personal.backgroundUpload')}
          <input
            type="file"
            aria-label={t(kind === 'avatar' ? 'personal.avatar' : 'personal.backgroundUpload')}
            accept="image/jpeg,image/png,image/webp"
            disabled={busy}
            onChange={(e) => {
              void upload(e.target.files?.[0], kind);
              e.target.value = '';
            }}
          />
        </label>
        {profile?.[kind === 'avatar' ? 'avatarUrl' : 'backgroundUrl'] && (
          <button
            type="button"
            className="text-link"
            disabled={busy}
            onClick={() => void removePhoto(kind)}
          >
            {t('personal.remove')}
          </button>
        )}
        <p>{t(kind === 'avatar' ? 'personal.photoNote' : 'personal.backgroundNote')}</p>
      </div>
    );
  }
  function checks(keys: (keyof Preferences)[]) {
    return (
      <div className="settings-controls">
        {keys.map((key) => (
          <label className="check-label" key={key}>
            <input
              type="checkbox"
              checked={!!prefs[key]}
              onChange={(e) => change({ ...prefs, [key]: e.target.checked })}
            />
            {key === 'captureEffect'
              ? courseCopy[i18n.language === 'uk' ? 'uk' : 'en'].capture
              : t(['sound', 'animations'].includes(key) ? `product.${key}` : `personal.${key}`)}
          </label>
        ))}
      </div>
    );
  }
  function options(key: 'moveInput' | 'animationSpeed' | 'density' | 'cards', values: string[]) {
    return (
      <label>
        {key === 'cards'
          ? courseCopy[i18n.language === 'uk' ? 'uk' : 'en'].cards
          : t(`personal.${key}`)}
        <Choice value={prefs[key]} onChange={(e) => change({ ...prefs, [key]: e.target.value })}>
          {values.map((v) => (
            <option key={v} value={v}>
              {key === 'cards'
                ? courseCopy[i18n.language === 'uk' ? 'uk' : 'en'][v as 'minimal' | 'diagram']
                : t(`personal.${v}`)}
            </option>
          ))}
        </Choice>
      </label>
    );
  }
  return (
    <>
      <PageHeading title={t('product.settings')} icon="settings" />
      <div className="personal-heading">
        <h2>{t('personal.title')}</h2>
        <p>{t('personal.note')}</p>
      </div>
      {error && (
        <p role="alert" className="notice error">
          {t(`personal.${error}`, {
            defaultValue: t(`errors.${error}`, { defaultValue: t('product.error') }),
          })}
        </p>
      )}
      {message && (
        <p role="status" className="notice">
          {message}
        </p>
      )}
      <nav className="settings-tabs" aria-label={t('product.settings')}>
        {['profile', 'board', 'interface', 'security'].map((key) => (
          <button
            type="button"
            key={key}
            aria-pressed={section === key}
            aria-controls={`settings-panel-${key}`}
            onClick={() => setSection(key)}
          >
            {t(`personal.${key}`)}
          </button>
        ))}
      </nav>
      <form onSubmit={(e) => void save(e)} hidden={section === 'security'}>
        <div className="settings-grid" id="settings-panel-profile" hidden={section !== 'profile'}>
          {user && profile ? (
            <>
              <section className="settings-card">
                <h2>{t('personal.profile')}</h2>
                <div className="photo-editor">
                  <div className={`profile-portrait avatar-${profile.avatar}`}>
                    <PlayerAvatar
                      key={profile.avatarUrl}
                      name={profile.displayName || profile.username}
                      url={profile.avatarUrl}
                    />
                  </div>
                  {uploadControl('avatar')}
                </div>
                <div className="simple-list">
                  <label>
                    {t('product.displayName')}
                    <input name="displayName" maxLength={40} defaultValue={profile.displayName} />
                  </label>
                  <label>
                    {t('product.bio')}
                    <textarea name="bio" maxLength={500} defaultValue={profile.bio} />
                  </label>
                  <label>
                    {t('personal.country')}
                    <Choice
                      name="country"
                      aria-label={t('personal.country')}
                      defaultValue={profile.country ?? 'none'}
                    >
                      <option value="none">{t('personal.noCountry')}</option>
                      {countryCodes
                        .map((code) => ({ code, name: regionName(code, i18n.language) }))
                        .sort((a, b) => a.name.localeCompare(b.name, i18n.language))
                        .map(({ code, name }) => (
                          <option key={code} value={code}>
                            {name}
                          </option>
                        ))}
                    </Choice>
                    <span className="field-hint">{t('personal.countryNote')}</span>
                  </label>
                  <label>
                    {t('product.avatar')}
                    <Choice name="avatar" defaultValue={profile.avatar}>
                      {['navy', 'slate', 'rose', 'sage'].map((v) => (
                        <option key={v} value={v}>
                          {t(`product.${v}`)}
                        </option>
                      ))}
                    </Choice>
                  </label>
                </div>
              </section>
              <section className="settings-card">
                <h2>{t('product.privacy')}</h2>
                <div className="simple-list">
                  <label className="check-label">
                    <input
                      name="publicProfile"
                      type="checkbox"
                      defaultChecked={profile.settings?.publicProfile}
                    />
                    {t('product.publicProfile')}
                  </label>
                  <label className="check-label">
                    <input
                      name="showOnline"
                      type="checkbox"
                      defaultChecked={profile.settings?.showOnline}
                    />
                    {t('product.showOnline')}
                  </label>
                  <label>
                    {t('product.invitations')}
                    <Choice name="invitations" defaultValue={profile.settings?.invitations}>
                      {['everyone', 'friends', 'none'].map((v) => (
                        <option key={v} value={v}>
                          {t(`product.${v}`)}
                        </option>
                      ))}
                    </Choice>
                  </label>
                  <label>
                    {t('product.timezone')}
                    <input name="timezone" defaultValue={profile.settings?.timezone} required />
                  </label>
                </div>
              </section>
            </>
          ) : (
            <section className="settings-card">
              <p>{t('product.guestNote')}</p>
              <Link className="button" to="/register">
                {t('auth.register')}
              </Link>
            </section>
          )}
        </div>
        <section
          className="settings-card appearance-settings"
          id="settings-panel-board"
          hidden={section !== 'board'}
        >
          <div className="settings-live-preview">
            <div className={`settings-board-preview theme-${prefs.board}`}>
              <PositionPreview game="chess" label={t('personal.preview')} />
            </div>
            <div>
              <h2>{t('personal.board')}</h2>
              <p>{t('personal.note')}</p>
            </div>
          </div>
          <fieldset>
            <legend>{t('product.board')}</legend>
            <div className="visual-choices">
              {['classic', 'walnut', 'ocean', 'forest', 'slate', 'sand'].map((board) => (
                <button
                  type="button"
                  className={`board-choice theme-${board}`}
                  key={board}
                  aria-pressed={prefs.board === board}
                  onClick={() => change({ ...prefs, board: board as Preferences['board'] })}
                >
                  <span className="mini-board" aria-hidden="true">
                    {Array.from({ length: 16 }, (_, i) => (
                      <i key={i} className={(Math.floor(i / 4) + (i % 4)) % 2 ? 'dark' : 'light'} />
                    ))}
                  </span>
                  <span>{t(`personal.${board}`)}</span>
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>{t('product.pieceSet')}</legend>
            <div className="segmented">
              {['solid', 'outline'].map((pieces) => (
                <button
                  type="button"
                  key={pieces}
                  aria-pressed={prefs.pieces === pieces}
                  onClick={() => change({ ...prefs, pieces: pieces as Preferences['pieces'] })}
                >
                  {t(`product.${pieces}`)}
                </button>
              ))}
            </div>
          </fieldset>
          {checks(['coordinates', 'lastMove', 'animations', 'captureEffect', 'sound'])}
          <div className="settings-selects">
            {options('moveInput', ['both', 'click', 'drag'])}
            {options('animationSpeed', ['slow', 'normal', 'fast'])}
            {options('cards', ['minimal', 'diagram'])}
          </div>
        </section>
        <section
          className="settings-card appearance-settings"
          id="settings-panel-interface"
          hidden={section !== 'interface'}
        >
          <h2>{t('personal.background')}</h2>
          <div className="visual-choices scene-choices">
            {['none', 'midnight', 'aurora', 'forest', 'sand', 'custom'].map((scene) => (
              <button
                type="button"
                key={scene}
                className={`scene-choice scene-${scene}`}
                aria-pressed={prefs.background === scene}
                disabled={scene === 'custom' && !profile?.backgroundUrl}
                title={
                  scene === 'custom' && !profile?.backgroundUrl
                    ? t('personal.chooseBackground')
                    : undefined
                }
                onClick={() => change({ ...prefs, background: scene as Preferences['background'] })}
              >
                <span className="scene-swatch" aria-hidden="true" />
                <span>{t(`personal.${scene}`)}</span>
              </button>
            ))}
          </div>
          {user && uploadControl('background')}
          {checks(['glass', 'showRatings'])}
          <p>{t('personal.glassNote')}</p>
          {options('density', ['comfortable', 'compact'])}
        </section>
        <div className="actions settings-save">
          <button className="button primary" disabled={busy}>
            {t('personal.save')}
          </button>
          <button
            type="button"
            className="button secondary"
            disabled={busy}
            onClick={() => change({ ...localPreferences(), ...profile?.settings?.preferences })}
          >
            {t('personal.cancel')}
          </button>
          <button
            type="button"
            className="text-link"
            disabled={busy}
            onClick={() => change({ ...defaultPreferences })}
          >
            {t('personal.reset')}
          </button>
        </div>
      </form>
      <section
        className="settings-card security-settings"
        id="settings-panel-security"
        hidden={section !== 'security'}
      >
        <h2>{t('product.accountSecurity')}</h2>
        <p>{t('personal.securityNote')}</p>
        {user ? (
          <>
            <button
              className="button secondary"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await api('/auth/logout', {});
                  setUser(null);
                  await ensurePlayer();
                  navigate('/account');
                })
              }
            >
              {t('product.logout')}
            </button>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void run(async () => {
                  await api('/platform/password', {
                    currentPassword: f.get('currentPassword'),
                    newPassword: f.get('newPassword'),
                  });
                  setUser(null);
                  navigate('/login');
                });
              }}
            >
              <h3>{t('product.password')}</h3>
              <label>
                {t('product.currentPassword')}
                <input
                  type="password"
                  name="currentPassword"
                  required
                  maxLength={128}
                  autoComplete="current-password"
                />
              </label>
              <label>
                {t('product.newPassword')}
                <input
                  type="password"
                  name="newPassword"
                  minLength={12}
                  maxLength={128}
                  required
                  autoComplete="new-password"
                />
              </label>
              <button className="button secondary" disabled={busy}>
                {t('product.password')}
              </button>
            </form>
            <section className="security-sessions">
              <h3>{t('personal.sessions')}</h3>
              <p>{t('personal.sessionNote')}</p>
              <ul>
                {sessions.map((s) => (
                  <li key={s.id}>
                    <strong>{s.current ? t('personal.current') : t('personal.created')}</strong>
                    <time dateTime={s.created_at}>
                      {new Intl.DateTimeFormat(i18n.language, {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      }).format(new Date(s.created_at))}
                    </time>
                  </li>
                ))}
              </ul>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  void run(async () => {
                    await api('/auth/revoke-sessions', { password: f.get('password') });
                    setSessions((await api<{ sessions: Session[] }>('/auth/sessions')).sessions);
                  });
                }}
              >
                <label>
                  {t('product.currentPassword')}
                  <input
                    type="password"
                    name="password"
                    required
                    maxLength={128}
                    autoComplete="current-password"
                  />
                </label>
                <button className="button secondary" disabled={busy}>
                  {t('personal.revoke')}
                </button>
              </form>
            </section>
            <section>
              <h3>{t('personal.recovery')}</h3>
              <p>{t('personal.recoveryNote')}</p>
              <Link className="button secondary" to="/forgot-password">
                {t('personal.resetLink')}
              </Link>
            </section>
            <button className="text-link danger-button" onClick={() => setDeleting(!deleting)}>
              {t('product.deleteAccount')}
            </button>
            {deleting && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  void run(async () => {
                    await api('/platform/delete-account', { password: f.get('password') });
                    setUser(null);
                    navigate('/');
                  });
                }}
              >
                <p>{t('product.deleteNote')}</p>
                <label>
                  {t('product.currentPassword')}
                  <input
                    type="password"
                    name="password"
                    required
                    maxLength={128}
                    autoComplete="current-password"
                  />
                </label>
                <button className="button danger-button" disabled={busy}>
                  {t('product.deleteConfirm')}
                </button>
              </form>
            )}
          </>
        ) : (
          <Link className="button secondary" to="/login">
            {t('nav.login')}
          </Link>
        )}
      </section>
      <Link className="text-link" to="/privacy">
        {i18n.language === 'uk' ? 'Політика конфіденційності' : 'Privacy policy'}
      </Link>
    </>
  );
}
