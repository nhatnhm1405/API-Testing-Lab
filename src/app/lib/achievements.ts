// ── Achievement definitions ────────────────────────────────────────────────
// Single source of truth for what a badge is and when it unlocks, shared by
// the dashboard's badge grid and the unlock-notification logic in App.tsx so
// the two can never drift out of sync.

export interface AchievementContext {
  doneCount: number;
  total: number;
  modulesDone: number;
  streak: number;
}

export interface AchievementDef {
  id: string;
  emoji: string;
  label: string;
  check: (ctx: AchievementContext) => boolean;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first-steps',  emoji: '🌱', label: 'First Steps',  check: c => c.doneCount >= 1 },
  { id: 'api-rookie',   emoji: '🔌', label: 'API Rookie',   check: c => c.modulesDone >= 1 },
  { id: 'streak-7',     emoji: '🔥', label: '7-day Streak', check: c => c.streak >= 7 },
  { id: 'halfway',      emoji: '🎯', label: 'Halfway',      check: c => c.doneCount >= Math.ceil(c.total / 2) },
  { id: 'course-clear', emoji: '🏆', label: 'Course Clear', check: c => c.total > 0 && c.doneCount === c.total },
];

export function getUnlockedIds(ctx: AchievementContext): Set<string> {
  return new Set(ACHIEVEMENTS.filter(a => a.check(ctx)).map(a => a.id));
}

const STORAGE_KEY = 'atl-unlocked-achievements';

export function loadUnlockedAchievements(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? new Set(JSON.parse(raw)) : new Set();
  } catch { return new Set(); }
}

export function saveUnlockedAchievements(ids: Set<string>) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify([...ids])); } catch { /* ignore */ }
}
