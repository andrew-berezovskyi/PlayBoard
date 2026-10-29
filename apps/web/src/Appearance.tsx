import { createContext, useContext, useEffect, useState, useRef, type ReactNode } from 'react';
import { useSession } from './session';
import { api } from './api';
import { localPreferences, type Preferences, type Profile } from './profile-types';
import { parsePreferences } from '../../../packages/shared/src/preferences';
type State = {
  preferences: Preferences;
  profile: Profile | null;
  preview: (p: Preferences) => void;
  reload: (keepPreview?: boolean) => void;
};
const Context = createContext<State>({
  preferences: localPreferences(),
  profile: null,
  preview: () => {},
  reload: () => {},
});
export const useAppearance = () => useContext(Context);
export function AppearanceProvider({ children }: { children: ReactNode }) {
  const { user, loading } = useSession();
  const keepPreview = useRef(false);
  const [preferences, setPreferences] = useState(localPreferences),
    [profile, setProfile] = useState<Profile | null>(null),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    if (loading) return;
    let active = true;
    const preserve = keepPreview.current;
    keepPreview.current = false;
    void api<{ profile: Profile | null }>('/platform/profile')
      .then(({ profile }) => {
        if (!active) return;
        setProfile(profile);
        if (profile?.settings) {
          const p = parsePreferences(profile.settings.preferences);
          if (!preserve) setPreferences(p);
          try {
            localStorage.setItem('playboard-preferences', JSON.stringify(p));
          } catch {
            /* optional storage */
          }
        } else setPreferences(localPreferences());
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user, loading, revision]);
  useEffect(() => {
    const root = document.documentElement;
    for (const [key, value] of Object.entries(preferences))
      root.dataset[`pref${key[0].toUpperCase()}${key.slice(1)}`] = String(value);
    // Only application-generated same-origin URLs may enter a CSS image value.
    const url = user && user.username === profile?.username ? profile.backgroundUrl : null;
    root.style.setProperty(
      '--custom-scene',
      url && /^\/api\/platform\/media\/[a-z0-9_]+\/background\/[a-f0-9-]+$/.test(url)
        ? `url("${url}")`
        : 'none',
    );
  }, [preferences, profile, user]);
  return (
    <Context.Provider
      value={{
        preferences,
        profile: user?.username === profile?.username ? profile : null,
        preview: setPreferences,
        reload: (keep = false) => {
          keepPreview.current = keep;
          setRevision((v) => v + 1);
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}
