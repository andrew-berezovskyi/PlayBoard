import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from './api';
import { useSession } from './session';
import { Icon } from './components';
import type { RecentMatch } from './RecentGames';

export function MatchSaveButton({
  match,
  onChange,
}: {
  match: RecentMatch;
  onChange?: () => void;
}) {
  const { user } = useSession(),
    { t } = useTranslation();
  const [saved, setSaved] = useState(!!match.saved),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const label = t(saved ? 'refine.unsave' : 'refine.save');
  if (!user)
    return (
      <Link
        className="icon-button match-save"
        to="/login"
        aria-label={t('refine.signInSave')}
        title={t('refine.signInSave')}
      >
        <Icon name="bookmark" />
      </Link>
    );
  async function toggle() {
    setBusy(true);
    setError('');
    try {
      const result = await api<{ saved: boolean }>(`/platform/saved/${match.id}`, {
        game: match.game,
        saved: !saved,
      });
      setSaved(result.saved);
      onChange?.();
    } catch (error) {
      setError(
        error instanceof ApiError && error.code === 'SAVED_LIMIT'
          ? 'refine.savedLimit'
          : 'refine.saveError',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="match-save-control">
      <button
        className={`icon-button match-save ${saved ? 'is-saved' : ''}`}
        disabled={busy || match.status !== 'finished'}
        aria-label={match.status === 'finished' ? label : t('refine.finishFirst')}
        aria-pressed={saved}
        title={match.status !== 'finished' ? t('refine.finishFirst') : label}
        onClick={() => void toggle()}
      >
        <Icon name={saved ? 'saved' : 'bookmark'} />
      </button>
      {error && (
        <span className="save-feedback" role="alert">
          {t(error)} <Link to="/account?tab=saved">{t('refine.saved')}</Link>
        </span>
      )}
    </div>
  );
}
