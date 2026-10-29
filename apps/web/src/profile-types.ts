import type { Preferences } from '../../../packages/shared/src/preferences';
import { parsePreferences } from '../../../packages/shared/src/preferences';
export { defaultPreferences, type Preferences } from '../../../packages/shared/src/preferences';
export type Profile = {
  username: string;
  displayName: string;
  bio: string;
  avatar: string;
  avatarUrl?: string | null;
  backgroundUrl?: string | null;
  country?: string | null;
  createdAt: string;
  stats: { games: number; wins: number; draws: number; losses: number };
  xp: number;
  level: number;
  streak: number;
  bestStreak: number;
  today: string;
  friendCount: number;
  ratingHistory: {
    match_id: string;
    pool: string;
    before_rating: number;
    after_rating: number;
    created_at: string;
  }[];
  seasonPoints: number;
  league: string;
  activity: string[];
  ratings: { pool: string; rating: number; deviation: number; games: number }[];
  achievements: { code: string }[];
  lessons: { lesson: string }[];
  history: {
    match_id: string;
    game: string;
    score: number;
    bot: boolean;
    rated: boolean;
    created_at: string;
  }[];
  settings?: {
    publicProfile: boolean;
    showOnline: boolean;
    invitations: 'everyone' | 'friends' | 'none';
    timezone: string;
    preferences: Partial<Preferences>;
  };
};
export function localPreferences(): Preferences {
  try {
    return parsePreferences(JSON.parse(localStorage.getItem('playboard-preferences') ?? '{}'));
  } catch {
    return parsePreferences({});
  }
}
