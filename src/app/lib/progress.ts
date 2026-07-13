// ── Per-learner progress persistence ──────────────────────────────────────
// XP, streak and lesson history used to be hardcoded constants that reset on
// every reload. This module makes them real: everything is read from and
// written to localStorage, keyed to this browser, so a learner's XP/streak
// actually reflect what they've done and survive a refresh.

const XP_KEY            = 'atl-xp';
const COMPLETED_KEY     = 'atl-completed-lessons';
const MISTAKES_KEY      = 'atl-mistakes';
const STREAK_KEY        = 'atl-streak';
const LAST_ACTIVE_KEY   = 'atl-last-active-date';
const ACTIVE_DATES_KEY  = 'atl-active-dates';

// Local (not UTC) calendar date as "YYYY-MM-DD" — using toISOString() here
// would shift the date near midnight for any non-UTC timezone.
function localISODate(d: Date): string {
  const y   = d.getFullYear();
  const m   = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function todayISO(): string {
  return localISODate(new Date());
}

// Both sides are plain "YYYY-MM-DD" strings, parsed as UTC midnight by Date —
// consistent on both sides, so the day difference is correct regardless of
// the learner's local timezone.
function daysBetween(a: string, b: string): number {
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86_400_000);
}

export function loadXP(defaultXP: number): number {
  try {
    const raw = localStorage.getItem(XP_KEY);
    return raw !== null ? Number(raw) : defaultXP;
  } catch { return defaultXP; }
}

export function saveXP(xp: number) {
  try { localStorage.setItem(XP_KEY, String(xp)); } catch { /* storage unavailable — ignore */ }
}

function loadIdSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    return raw ? new Set(JSON.parse(raw)) : new Set();
  } catch { return new Set(); }
}

function saveIdSet(key: string, ids: Set<string>) {
  try { localStorage.setItem(key, JSON.stringify([...ids])); } catch { /* ignore */ }
}

export const loadCompletedLessons = () => loadIdSet(COMPLETED_KEY);
export const saveCompletedLessons = (s: Set<string>) => saveIdSet(COMPLETED_KEY, s);
export const loadMistakes = () => loadIdSet(MISTAKES_KEY);
export const saveMistakes = (s: Set<string>) => saveIdSet(MISTAKES_KEY, s);

export interface StreakState {
  streak: number;
  lastActiveDate: string | null;
  /** Calendar dates (local, "YYYY-MM-DD") the learner completed at least one lesson on. */
  activeDates: string[];
}

export function loadStreakState(defaultStreak: number): StreakState {
  try {
    const streakRaw = localStorage.getItem(STREAK_KEY);
    if (streakRaw === null) return { streak: defaultStreak, lastActiveDate: null, activeDates: [] };
    const activeRaw = localStorage.getItem(ACTIVE_DATES_KEY);
    return {
      streak: Number(streakRaw),
      lastActiveDate: localStorage.getItem(LAST_ACTIVE_KEY),
      activeDates: activeRaw ? JSON.parse(activeRaw) : [],
    };
  } catch { return { streak: defaultStreak, lastActiveDate: null, activeDates: [] }; }
}

function saveStreakState(s: StreakState) {
  try {
    localStorage.setItem(STREAK_KEY, String(s.streak));
    if (s.lastActiveDate) localStorage.setItem(LAST_ACTIVE_KEY, s.lastActiveDate);
    // Keep ~2 months of history — plenty for the week view, never unbounded growth.
    localStorage.setItem(ACTIVE_DATES_KEY, JSON.stringify(s.activeDates.slice(-60)));
  } catch { /* ignore */ }
}

/**
 * Call when a learner completes a lesson. Increments the streak once per
 * calendar day: +1 if the previous active day was yesterday, reset to 1 if
 * there was a gap, unchanged if today was already counted.
 */
export function recordActivityToday(state: StreakState): StreakState {
  const today = todayISO();
  if (state.lastActiveDate === today) {
    if (state.activeDates.includes(today)) return state;
    const next = { ...state, activeDates: [...state.activeDates, today] };
    saveStreakState(next);
    return next;
  }
  const gap = state.lastActiveDate ? daysBetween(state.lastActiveDate, today) : null;
  const streak = gap === 1 ? state.streak + 1 : 1;
  const next: StreakState = { streak, lastActiveDate: today, activeDates: [...state.activeDates, today] };
  saveStreakState(next);
  return next;
}

/**
 * The streak as it should be *displayed*: a streak silently breaks once a
 * full day is missed, even before the learner opens the app again today.
 */
export function effectiveStreak(state: StreakState): number {
  if (!state.lastActiveDate) return 0;
  return daysBetween(state.lastActiveDate, todayISO()) > 1 ? 0 : state.streak;
}

/** Mon..Sun completion dots for the current week, driven by real activity dates. */
export function weekPips(activeDates: string[]): boolean[] {
  const now = new Date();
  const mondayOffset = (now.getDay() + 6) % 7; // 0=Mon..6=Sun
  const monday = new Date(now);
  monday.setDate(now.getDate() - mondayOffset);
  const set = new Set(activeDates);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return set.has(localISODate(d));
  });
}

export function todayIndex(): number {
  return (new Date().getDay() + 6) % 7; // 0=Mon..6=Sun
}
