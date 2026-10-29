import { useState, useEffect } from 'react';
import { useAppearance } from './Appearance';
export function usePreferences() {
  const { preferences } = useAppearance();
  const state = useState(preferences);
  const set = state[1];
  useEffect(() => set(preferences), [preferences, set]);
  return state;
}
