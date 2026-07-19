import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import confetti from "canvas-confetti";
import { toast } from "sonner";
import { NavBar } from "./components/NavBar";
import { GuidedTour, type TourStep } from "./components/GuidedTour";
import { HomeDashboard } from "./components/HomeDashboard";
import { LearningPath } from "./components/LearningPath";
import { LessonLaunchTransition, type LaunchOriginRect } from "./components/LessonLaunchTransition";
import { LessonScreen } from "./components/LessonScreen";
import { ResultScreen } from "./components/ResultScreen";
import { SkillCheckScreen } from "./components/SkillCheckScreen";
import { ConceptDiagrams } from "./components/ConceptDiagrams";
import { APISimulator } from "./components/APISimulator";
import { MistakesReview } from "./components/MistakesReview";
import { Toaster } from "./components/ui/sonner";
import { MODULES } from "./data/courseData";
import {
  createPageMotionConfig,
  pageMotionTransition,
  pageMotionVariants,
  useReducedMotionPreference,
  type MotionDirection,
  type PageMotionConfig,
  type PageMotionKind,
} from "./lib/motion";
import { playSound } from "./lib/sound";
import {
  loadXP, saveXP, loadCompletedLessons, saveCompletedLessons, loadMistakes, saveMistakes,
  loadStreakState, recordActivityToday, effectiveStreak, type StreakState,
} from "./lib/progress";
import { ACHIEVEMENTS, getUnlockedIds, loadUnlockedAchievements, saveUnlockedAchievements, type AchievementDef } from "./lib/achievements";
import type { NodeCompletionResult, PendingNodeCompletion } from "./types/lessonSession";

export type View = 'home' | 'path' | 'lesson' | 'result' | 'skill-check' | 'diagrams' | 'simulator' | 'review';

const ALL_VIEWS: View[] = ['home', 'path', 'lesson', 'result', 'skill-check', 'diagrams', 'simulator', 'review'];
const NO_NAV: View[] = ['lesson'];
const ATL_HISTORY_VERSION = 1;
const SCROLL_TOP_VIEWS: View[] = ['lesson', 'diagrams', 'simulator'];
const GAME_NODE_ID = 'api-pho-game';
const SIMULATOR_NODE_ID = 'api-testing-lab';
const isVisibleModule = (module: (typeof MODULES)[number]) => !module.hidden;
const isMainPathModule = (module: (typeof MODULES)[number]) => isVisibleModule(module) && module.pathPlacement !== 'post-final';

const isView = (value: unknown): value is View => typeof value === 'string' && ALL_VIEWS.includes(value as View);

type AtlHistoryState = {
  atl: true;
  version: 1;
  view: View;
  entryId: number;
  pathScrollY?: number;
};

type PathLaunch = {
  key: number;
  seq: number;
  nextState: AtlHistoryState;
  direction: MotionDirection;
  originRect?: LaunchOriginRect;
  midpointCommitted: boolean;
};

type LessonExitSnapshot = {
  moduleIdx: number;
  completedLessons: Set<string>;
  xp: number;
  mistakes: Set<string>;
  streakState: StreakState;
  unlockedAchievements: Set<string>;
};

const isAtlHistoryState = (value: unknown): value is AtlHistoryState => {
  if (!value || typeof value !== 'object') return false;
  const state = value as Partial<AtlHistoryState>;
  return (
    state.atl === true &&
    state.version === ATL_HISTORY_VERSION &&
    isView(state.view) &&
    typeof state.entryId === 'number' &&
    Number.isFinite(state.entryId) &&
    (state.pathScrollY === undefined || (typeof state.pathScrollY === 'number' && Number.isFinite(state.pathScrollY)))
  );
};

const getCurrentAtlHistoryState = () => {
  if (typeof window === 'undefined') return null;
  return isAtlHistoryState(window.history.state) ? window.history.state : null;
};

const createAtlHistoryState = (view: View, entryId: number, pathScrollY?: number): AtlHistoryState => ({
  atl: true,
  version: ATL_HISTORY_VERSION,
  view,
  entryId,
  ...(pathScrollY === undefined ? {} : { pathScrollY }),
});

const getUnsafeEntryId = (value: unknown) => {
  if (!value || typeof value !== 'object') return undefined;
  const entryId = (value as { entryId?: unknown }).entryId;
  return typeof entryId === 'number' && Number.isFinite(entryId) ? entryId : undefined;
};

const getPageMotionKind = (from: View, to: View, direction: MotionDirection): PageMotionKind => {
  if (from === to) return 'instant';
  if (direction === 'forward' && from === 'path' && (to === 'lesson' || to === 'diagrams')) return 'path-launch';
  return 'standard';
};

const visuallyHiddenStyle = {
  position: 'absolute',
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
  border: 0,
} as const;

// First-visit coachmark tour over the dashboard: spotlights each region and
// explains what it's for (mobile-game style), then is remembered so it only
// runs once.
const TOUR_SEEN_KEY = 'atl-home-tour-seen';
const hasSeenTour = () => {
  try { return typeof localStorage !== 'undefined' && localStorage.getItem(TOUR_SEEN_KEY) === '1'; }
  catch { return false; }
};
const markTourSeen = () => {
  try { localStorage.setItem(TOUR_SEEN_KEY, '1'); } catch { /* storage unavailable — ignore */ }
};

const HOME_TOUR: TourStep[] = [
  { anchor: 'start', title: 'Start here', body: 'Open the course path to begin with the API game, then continue through every lesson node.' },
];

export default function App() {
  const initialHistoryStateRef = useRef<AtlHistoryState | null | undefined>(undefined);
  if (initialHistoryStateRef.current === undefined) {
    initialHistoryStateRef.current = getCurrentAtlHistoryState();
  }
  const initialHistoryState = initialHistoryStateRef.current;
  const initialView = initialHistoryState?.view ?? 'home';
  const initialEntryId = initialHistoryState?.entryId ?? 1;

  const [view,             setViewState]        = useState<View>(initialView);
  const viewRef = useRef<View>(initialView);
  const currentEntryIdRef = useRef(initialEntryId);
  const nextEntryIdRef = useRef(initialEntryId + 1);
  const isMountedRef = useRef(false);
  const navigationSeqRef = useRef(0);
  const pathLaunchRef = useRef<PathLaunch | null>(null);
  const pathLaunchTimeoutRef = useRef<number | null>(null);
  const historyBackFallbackTimeoutRef = useRef<number | null>(null);
  const pathReturnEntryIdRef = useRef<number | null>(null);
  const pendingScrollRef = useRef<{ view: View; top: number } | null>(
    initialView === 'path' && initialHistoryState?.pathScrollY !== undefined
      ? { view: 'path', top: initialHistoryState.pathScrollY }
      : null
  );
  const reducedMotion = useReducedMotionPreference();
  const [pageTransition,   setPageTransition]   = useState<PageMotionConfig>(() =>
    createPageMotionConfig('instant', 'neutral', initialEntryId, false)
  );
  const [pathLaunch,       setPathLaunch]       = useState<PathLaunch | null>(null);
  const [lessonExitPromptOpen, setLessonExitPromptOpen] = useState(false);
  const [showTour,         setShowTour]         = useState(() => !hasSeenTour());
  // XP, streak and lesson history are per-learner and persisted to localStorage
  // (see lib/progress.ts) so they reflect real progress instead of resetting
  // on every reload, and update live everywhere they're shown as state changes.
  const [completedLessons, setCompletedLessons] = useState<Set<string>>(() => loadCompletedLessons());
  const [xp,               setXP]               = useState(() => loadXP(0));
  const [streakState,      setStreakState]      = useState<StreakState>(() => loadStreakState(0));
  const [unlockedAchievements, setUnlockedAchievements] = useState<Set<string>>(() => loadUnlockedAchievements());
  const streak = effectiveStreak(streakState);
  // Lessons the user answered incorrectly (noted for review)
  const [mistakes,         setMistakes]         = useState<Set<string>>(() => loadMistakes());
  // Module whose completion screen is currently shown
  const [resultModuleIdx,  setResultModuleIdx]  = useState(0);
  // The lesson currently open in the lesson view. Free-roam: any module/lesson
  // can be targeted directly, so the active lesson is explicit rather than
  // implicitly derived from progress.
  const [lessonTarget,     setLessonTarget]     = useState({ moduleIdx: 0, lessonIdx: 0 });
  const [activePathNodeId, setActivePathNodeId] = useState<string | undefined>(undefined);
  const [pendingNodeCompletion, setPendingNodeCompletion] = useState<PendingNodeCompletion | null>(null);
  const lessonExitSnapshotRef = useRef<LessonExitSnapshot | null>(null);
  const skipNextLessonPathPromptRef = useRef(false);
  const completedLessonsRef = useRef(completedLessons);
  const xpRef = useRef(xp);
  const mistakesRef = useRef(mistakes);
  const streakStateRef = useRef(streakState);
  const unlockedAchievementsRef = useRef(unlockedAchievements);
  const lessonTargetRef = useRef(lessonTarget);
  useEffect(() => { saveXP(xp); }, [xp]);
  useEffect(() => { saveCompletedLessons(completedLessons); }, [completedLessons]);
  useEffect(() => { saveMistakes(mistakes); }, [mistakes]);
  useEffect(() => {
    completedLessonsRef.current = completedLessons;
  }, [completedLessons]);
  useEffect(() => {
    xpRef.current = xp;
  }, [xp]);
  useEffect(() => {
    mistakesRef.current = mistakes;
  }, [mistakes]);
  useEffect(() => {
    streakStateRef.current = streakState;
  }, [streakState]);
  useEffect(() => {
    unlockedAchievementsRef.current = unlockedAchievements;
  }, [unlockedAchievements]);
  useEffect(() => {
    lessonTargetRef.current = lessonTarget;
  }, [lessonTarget]);

  const clearPathLaunchTimeout = () => {
    if (pathLaunchTimeoutRef.current !== null) {
      window.clearTimeout(pathLaunchTimeoutRef.current);
      pathLaunchTimeoutRef.current = null;
    }
  };

  const clearHistoryBackFallbackTimeout = () => {
    if (historyBackFallbackTimeoutRef.current !== null) {
      window.clearTimeout(historyBackFallbackTimeoutRef.current);
      historyBackFallbackTimeoutRef.current = null;
    }
  };

  const cloneStreakState = (state: StreakState): StreakState => ({
    ...state,
    activeDates: [...state.activeDates],
  });

  const getModuleLessonIds = (moduleIdx: number) => new Set(MODULES[moduleIdx].lessons.map(lesson => lesson.id));

  const estimateCompletedModuleXP = (moduleIdx: number, completed: Set<string>) =>
    MODULES[moduleIdx].lessons.reduce(
      (sum, lesson) => completed.has(lesson.id) ? sum + lesson.xp : sum,
      0
    );

  const getAchievementsForProgress = (completed: Set<string>, nextStreakState: StreakState) => {
    const visibleModules = MODULES.filter(isVisibleModule);
    const total = visibleModules.reduce((sum, module) => sum + module.lessons.length, 0);
    const doneCount = visibleModules.reduce(
      (sum, module) => sum + module.lessons.filter(lesson => completed.has(lesson.id)).length,
      0
    );
    const modulesDone = visibleModules.filter(module => module.lessons.every(lesson => completed.has(lesson.id))).length;
    return getUnlockedIds({ doneCount, total, modulesDone, streak: effectiveStreak(nextStreakState) });
  };

  const createLessonExitSnapshot = (moduleIdx: number): LessonExitSnapshot => ({
    moduleIdx,
    completedLessons: new Set(completedLessonsRef.current),
    xp: xpRef.current,
    mistakes: new Set(mistakesRef.current),
    streakState: cloneStreakState(streakStateRef.current),
    unlockedAchievements: new Set(unlockedAchievementsRef.current),
  });

  const beginLessonExitSnapshot = (moduleIdx: number) => {
    lessonExitSnapshotRef.current = createLessonExitSnapshot(moduleIdx);
  };

  const getNextPathNodeId = (completed: Set<string>) => {
    const anyMainLessonDone = MODULES
      .filter(isMainPathModule)
      .some(module => module.lessons.some(lesson => completed.has(lesson.id)));
    if (!completed.has(GAME_NODE_ID) && !anyMainLessonDone) return GAME_NODE_ID;

    const nextLesson = MODULES.filter(isMainPathModule).flatMap(module => module.lessons).find(lesson => !completed.has(lesson.id));
    return nextLesson?.id ?? SIMULATOR_NODE_ID;
  };

  const areMainLessonsComplete = (completed: Set<string>) =>
    MODULES.filter(isMainPathModule).every(module => module.lessons.every(lesson => completed.has(lesson.id)));

  const areAllLessonsComplete = (completed: Set<string>) =>
    MODULES.filter(isVisibleModule).every(module => module.lessons.every(lesson => completed.has(lesson.id)));

  const getLessonMetaById = (lessonId: string) => {
    for (let moduleIdx = 0; moduleIdx < MODULES.length; moduleIdx++) {
      if (!isVisibleModule(MODULES[moduleIdx])) continue;
      const lessonIdx = MODULES[moduleIdx].lessons.findIndex(lesson => lesson.id === lessonId);
      if (lessonIdx !== -1) {
        return {
          moduleIdx,
          lessonIdx,
          module: MODULES[moduleIdx],
          lesson: MODULES[moduleIdx].lessons[lessonIdx],
        };
      }
    }
    return null;
  };

  const getSequentialNextNodeId = (lessonId: string, completed: Set<string>) => {
    const lessonMeta = getLessonMetaById(lessonId);
    if (lessonMeta?.module.pathPlacement === 'post-final') return null;

    const lessonOrder = MODULES.filter(isMainPathModule).flatMap(module => module.lessons.map(lesson => lesson.id));
    const index = lessonOrder.indexOf(lessonId);
    if (index >= 0 && index < lessonOrder.length - 1) return lessonOrder[index + 1];
    if (index === lessonOrder.length - 1 && areMainLessonsComplete(completed)) return SIMULATOR_NODE_ID;
    return null;
  };

  const restoreLessonExitSnapshot = () => {
    const snapshot = lessonExitSnapshotRef.current;
    const exitingTarget = lessonTargetRef.current;
    const exitingLessonId = MODULES[exitingTarget.moduleIdx]?.lessons[exitingTarget.lessonIdx]?.id;
    const nextCompleted = snapshot ? new Set(snapshot.completedLessons) : new Set<string>();
    const nextMistakes = snapshot ? new Set(snapshot.mistakes) : new Set<string>();
    const nextXP = snapshot ? snapshot.xp : 0;
    const nextStreakState = snapshot ? cloneStreakState(snapshot.streakState) : streakStateRef.current;
    const nextAchievements = snapshot
      ? new Set(snapshot.unlockedAchievements)
      : getAchievementsForProgress(nextCompleted, nextStreakState);

    completedLessonsRef.current = nextCompleted;
    xpRef.current = nextXP;
    mistakesRef.current = nextMistakes;
    streakStateRef.current = nextStreakState;
    unlockedAchievementsRef.current = nextAchievements;

    setCompletedLessons(nextCompleted);
    setXP(nextXP);
    setMistakes(nextMistakes);
    setStreakState(nextStreakState);
    setUnlockedAchievements(nextAchievements);
    saveUnlockedAchievements(nextAchievements);

    lessonExitSnapshotRef.current = null;
    const resetTarget = { moduleIdx: 0, lessonIdx: 0 };
    lessonTargetRef.current = resetTarget;
    setLessonTarget(resetTarget);
    setActivePathNodeId(exitingLessonId ?? getNextPathNodeId(nextCompleted));
  };

  const requestLessonPathExit = () => {
    setLessonExitPromptOpen(true);
  };

  const keepLessonOpen = () => {
    setLessonExitPromptOpen(false);
  };

  const quitLessonToPath = () => {
    setLessonExitPromptOpen(false);
    restoreLessonExitSnapshot();
    skipNextLessonPathPromptRef.current = true;
    cancelPendingNavigation();
    navigateBackToPath();
  };

  function cancelPendingNavigation() {
    navigationSeqRef.current += 1;
    clearPathLaunchTimeout();
    clearHistoryBackFallbackTimeout();
    pathLaunchRef.current = null;
    if (isMountedRef.current) setPathLaunch(null);
    return navigationSeqRef.current;
  }

  const persistPathScrollY = () => {
    const current = getCurrentAtlHistoryState();
    if (!current || current.view !== 'path') return;
    const nextState = createAtlHistoryState('path', current.entryId, window.scrollY);
    window.history.replaceState(nextState, '', window.location.href);
    currentEntryIdRef.current = current.entryId;
  };

  const applyHistoryState = (
    state: AtlHistoryState,
    direction: MotionDirection,
    shouldFocusHeading: boolean
  ) => {
    const from = viewRef.current;
    const to = state.view;
    const kind = getPageMotionKind(from, to, direction);
    const focusHeading = shouldFocusHeading && from !== to;

    currentEntryIdRef.current = state.entryId;
    nextEntryIdRef.current = Math.max(nextEntryIdRef.current, state.entryId + 1);
    viewRef.current = to;

    if (to === 'path') {
      pendingScrollRef.current = { view: to, top: state.pathScrollY ?? 0 };
    } else if (SCROLL_TOP_VIEWS.includes(to)) {
      pendingScrollRef.current = { view: to, top: 0 };
    } else {
      pendingScrollRef.current = null;
    }

    setPageTransition(createPageMotionConfig(kind, direction, state.entryId, focusHeading));
    setViewState(to);
  };

  const pushAppHistoryState = (state: AtlHistoryState) => {
    window.history.pushState(state, '', window.location.href);
    currentEntryIdRef.current = state.entryId;
    nextEntryIdRef.current = Math.max(nextEntryIdRef.current, state.entryId + 1);
  };

  const replaceAppHistoryState = (state: AtlHistoryState) => {
    window.history.replaceState(state, '', window.location.href);
    currentEntryIdRef.current = state.entryId;
    nextEntryIdRef.current = Math.max(nextEntryIdRef.current, state.entryId + 1);
  };

  const commitPushedNavigation = (state: AtlHistoryState, direction: MotionDirection, shouldFocusHeading = true) => {
    if (viewRef.current === 'path' && state.view !== 'path') persistPathScrollY();
    pushAppHistoryState(state);
    applyHistoryState(state, direction, shouldFocusHeading);
  };

  const fallbackReplaceToPath = (direction: MotionDirection) => {
    skipNextLessonPathPromptRef.current = false;
    const entryId = currentEntryIdRef.current;
    const state = createAtlHistoryState('path', entryId, 0);
    replaceAppHistoryState(state);
    pathReturnEntryIdRef.current = null;
    applyHistoryState(state, direction, true);
  };

  const navigateBackToPath = () => {
    const seq = navigationSeqRef.current;
    const pathEntryId = pathReturnEntryIdRef.current;

    if (pathEntryId !== null && pathEntryId < currentEntryIdRef.current) {
      historyBackFallbackTimeoutRef.current = window.setTimeout(() => {
        if (!isMountedRef.current || navigationSeqRef.current !== seq) return;
        fallbackReplaceToPath('backward');
      }, 700);
      window.history.back();
      return;
    }

    fallbackReplaceToPath('backward');
  };

  const finishPathLaunch = (seq: number) => {
    const launch = pathLaunchRef.current;
    if (!launch || launch.seq !== seq || navigationSeqRef.current !== seq || !isMountedRef.current) return;
    clearPathLaunchTimeout();
    pathLaunchRef.current = null;
    setPathLaunch(null);
    if (!launch.midpointCommitted) {
      commitPushedNavigation(launch.nextState, launch.direction);
      return;
    }

    window.requestAnimationFrame(() => {
      const screen = document.querySelector<HTMLElement>(`[data-atl-screen="${launch.nextState.view}"]`);
      const heading =
        screen?.querySelector<HTMLElement>('h1') ??
        screen?.querySelector<HTMLElement>('h2, [role="heading"]');
      if (!heading) return;
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    });
  };

  const commitPathLaunchMidpoint = (seq: number) => {
    const launch = pathLaunchRef.current;
    if (
      !launch ||
      launch.seq !== seq ||
      launch.midpointCommitted ||
      navigationSeqRef.current !== seq ||
      !isMountedRef.current
    ) {
      return;
    }

    const committedLaunch = { ...launch, midpointCommitted: true };
    pathLaunchRef.current = committedLaunch;
    setPathLaunch(committedLaunch);
    commitPushedNavigation(launch.nextState, launch.direction, false);
  };

  const startPathLaunch = (
    nextState: AtlHistoryState,
    direction: MotionDirection,
    seq: number,
    originRect?: LaunchOriginRect
  ) => {
    pathReturnEntryIdRef.current = currentEntryIdRef.current;
    const launch = {
      key: Date.now(),
      seq,
      nextState,
      direction,
      originRect,
      midpointCommitted: false,
    };
    pathLaunchRef.current = launch;
    setPathLaunch(launch);
    pathLaunchTimeoutRef.current = window.setTimeout(() => finishPathLaunch(seq), 2200);
  };

  const navigate = (next: View, launchOriginRect?: LaunchOriginRect) => {
    const from = viewRef.current;
    if (from === next) {
      cancelPendingNavigation();
      return;
    }

    const seq = cancelPendingNavigation();

    if (from === 'lesson' && next === 'path') {
      requestLessonPathExit();
      return;
    }

    if ((from === 'lesson' || from === 'diagrams') && next === 'path') {
      if (from === 'diagrams') {
        setActivePathNodeId(getNextPathNodeId(completedLessonsRef.current));
      }
      navigateBackToPath();
      return;
    }

    if (from === 'path') persistPathScrollY();

    const entryId = nextEntryIdRef.current;
    nextEntryIdRef.current += 1;
    const nextState = createAtlHistoryState(next, entryId);
    const direction: MotionDirection = 'forward';

    if (from === 'path' && (next === 'lesson' || next === 'diagrams')) {
      startPathLaunch(nextState, direction, seq, launchOriginRect);
      return;
    }

    pathReturnEntryIdRef.current = null;
    commitPushedNavigation(nextState, direction);
  };

  useEffect(() => {
    isMountedRef.current = true;

    const current = getCurrentAtlHistoryState();
    if (!current) {
      const repaired = createAtlHistoryState(viewRef.current, currentEntryIdRef.current);
      replaceAppHistoryState(repaired);
    } else {
      currentEntryIdRef.current = current.entryId;
      nextEntryIdRef.current = Math.max(nextEntryIdRef.current, current.entryId + 1);
    }

    const handlePopState = (event: PopStateEvent) => {
      cancelPendingNavigation();

      if (!isAtlHistoryState(event.state)) {
        const repairedEntryId = getUnsafeEntryId(event.state) ?? currentEntryIdRef.current;
        const repaired = createAtlHistoryState('home', repairedEntryId);
        replaceAppHistoryState(repaired);
        applyHistoryState(repaired, 'neutral', true);
        return;
      }

      if (viewRef.current === 'lesson' && event.state.view === 'path') {
        if (skipNextLessonPathPromptRef.current) {
          skipNextLessonPathPromptRef.current = false;
        } else {
          const restored = createAtlHistoryState('lesson', currentEntryIdRef.current);
          pushAppHistoryState(restored);
          requestLessonPathExit();
          return;
        }
      }

      const direction: MotionDirection =
        event.state.entryId < currentEntryIdRef.current
          ? 'backward'
          : event.state.entryId > currentEntryIdRef.current
          ? 'forward'
          : 'neutral';

      if (event.state.view === 'path') pathReturnEntryIdRef.current = null;
      applyHistoryState(event.state, direction, true);
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      isMountedRef.current = false;
      cancelPendingNavigation();
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  useEffect(() => {
    if (view !== 'path') return;

    let raf = 0;
    const save = () => {
      window.cancelAnimationFrame(raf);
      raf = window.requestAnimationFrame(persistPathScrollY);
    };

    window.addEventListener('scroll', save, { passive: true });
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', save);
    };
  }, [view]);

  const finishTour = () => { markTourSeen(); setShowTour(false); };

  // Celebrate a single newly-unlocked badge: sound + a bespoke gold toast + a small confetti burst.
  const notifyAchievement = (a: AchievementDef) => {
    playSound('achievement');
    confetti({ particleCount: 90, spread: 75, origin: { y: 0.25 }, colors: ['#F4CE7B', '#FFE3B0', '#2E5BFF', '#8B5CF6'], scalar: 0.95 });
    toast.custom(() => <AchievementToast emoji={a.emoji} label={a.label} />, { duration: 4200 });
  };

  // Diff freshly-computed unlocked badges against what's already been notified,
  // so achievements fire exactly once, right when they're earned.
  const checkAchievements = (ctx: { doneCount: number; total: number; modulesDone: number; streak: number }) => {
    const nextUnlocked = getUnlockedIds(ctx);
    const currentUnlocked = unlockedAchievementsRef.current;
    const newly = ACHIEVEMENTS.filter(a => nextUnlocked.has(a.id) && !currentUnlocked.has(a.id));
    if (newly.length === 0) return;
    const merged = new Set([...currentUnlocked, ...newly.map(a => a.id)]);
    unlockedAchievementsRef.current = merged;
    setUnlockedAchievements(merged);
    saveUnlockedAchievements(merged);
    newly.forEach((a, i) => setTimeout(() => notifyAchievement(a), i * 550));
  };

  // Start the explicitly selected lesson. Learning Path selection controls which
  // node is current; completing a lesson is still the only thing that mutates
  // XP, streak and course progress.
  const openLesson = (moduleIdx: number, lessonIdx: number, originRect?: LaunchOriginRect) => {
    const safeModuleIdx = Math.min(Math.max(moduleIdx, 0), MODULES.length - 1);
    const mod = MODULES[safeModuleIdx];
    if (!isVisibleModule(mod)) {
      setActivePathNodeId(getNextPathNodeId(completedLessonsRef.current));
      return;
    }
    const safeLessonIdx = Math.min(Math.max(lessonIdx, 0), mod.lessons.length - 1);
    const requestedLesson = mod.lessons[safeLessonIdx];
    const nextTarget = { moduleIdx: safeModuleIdx, lessonIdx: safeLessonIdx };

    setPendingNodeCompletion(null);
    beginLessonExitSnapshot(safeModuleIdx);
    lessonTargetRef.current = nextTarget;
    setLessonTarget(nextTarget);
    setActivePathNodeId(requestedLesson.id);
    navigate('lesson', originRect);
  };

  const openGame = (originRect?: LaunchOriginRect) => {
    setActivePathNodeId(GAME_NODE_ID);
    navigate('diagrams', originRect);
  };

  const openSimulator = (originRect?: LaunchOriginRect) => {
    const currentCompleted = completedLessonsRef.current;
    if (!areMainLessonsComplete(currentCompleted)) {
      setActivePathNodeId(getNextPathNodeId(currentCompleted));
      return;
    }

    setActivePathNodeId(SIMULATOR_NODE_ID);
    navigate('simulator', originRect);
  };

  useEffect(() => {
    if (view !== 'simulator') return;

    const currentCompleted = completedLessonsRef.current;
    if (areMainLessonsComplete(currentCompleted)) return;

    setActivePathNodeId(getNextPathNodeId(currentCompleted));
    fallbackReplaceToPath('backward');
  }, [completedLessons, view]);

  const markGameComplete = () => {
    const currentCompleted = completedLessonsRef.current;
    if (!currentCompleted.has(GAME_NODE_ID)) {
      const nextCompleted = new Set([...currentCompleted, GAME_NODE_ID]);
      completedLessonsRef.current = nextCompleted;
      setCompletedLessons(nextCompleted);
    }

    const firstLessonId = MODULES[0]?.lessons[0]?.id;
    if (firstLessonId) setActivePathNodeId(firstLessonId);
  };

  const dismissNodeCompletion = () => {
    setPendingNodeCompletion(null);
  };

  const handleLessonComplete = (result: NodeCompletionResult) => {
    const lessonMeta = getLessonMetaById(result.nodeId);
    if (!lessonMeta) return;

    const wasAlreadyCompleted = completedLessonsRef.current.has(result.nodeId);
    const newCompleted = new Set(completedLessonsRef.current);
    newCompleted.add(result.nodeId);
    const committedXP = wasAlreadyCompleted ? 0 : result.xpEarned;
    const nextXP = xpRef.current + committedXP;

    completedLessonsRef.current = newCompleted;
    xpRef.current = nextXP;
    setCompletedLessons(newCompleted);
    setXP(nextXP);

    const newStreakState = wasAlreadyCompleted
      ? streakStateRef.current
      : recordActivityToday(streakStateRef.current);
    streakStateRef.current = newStreakState;
    setStreakState(newStreakState);

    const visibleModules = MODULES.filter(isVisibleModule);
    const total       = visibleModules.reduce((s, m) => s + m.lessons.length, 0);
    const doneCount   = visibleModules.reduce((s, m) => s + m.lessons.filter(l => newCompleted.has(l.id)).length, 0);
    const modulesDone = visibleModules.filter(m => m.lessons.every(l => newCompleted.has(l.id))).length;
    checkAchievements({ doneCount, total, modulesDone, streak: effectiveStreak(newStreakState) });

    const courseNowComplete = areAllLessonsComplete(newCompleted);
    const nextNodeId = getSequentialNextNodeId(result.nodeId, newCompleted);

    setPendingNodeCompletion({
      ...result,
      xpEarned: committedXP,
      nodeTitle: lessonMeta.lesson.title,
      moduleTitle: lessonMeta.module.title,
      moduleNumber: lessonMeta.moduleIdx + 1,
      nextNodeId,
      courseComplete: courseNowComplete,
    });

    lessonExitSnapshotRef.current = null;
    setActivePathNodeId(result.nodeId);
    skipNextLessonPathPromptRef.current = true;
    cancelPendingNavigation();
    navigateBackToPath();
  };

  const noteMistake = (lessonId: string) => {
    setMistakes(prev => {
      if (prev.has(lessonId)) return prev;
      const next = new Set([...prev, lessonId]);
      mistakesRef.current = next;
      return next;
    });
  };

  // Advance from a module's skill-check into the first lesson of the NEXT module.
  // Without this the skill-check just reopened `lessonTarget`, which still pointed
  // at the last lesson of the module the learner just finished — hence the loop.
  const goToNextModule = () => {
    const nextIdx = MODULES.findIndex((module, index) => index > resultModuleIdx && isVisibleModule(module));
    if (nextIdx !== -1) {
      openLesson(nextIdx, 0);
    } else {
      navigate('path');
    }
  };

  // Wipe a module's progress (and its noted mistakes) and replay it from lesson 1.
  const restartModule = (moduleIdx: number) => {
    const ids = MODULES[moduleIdx].lessons.map(l => l.id);
    const nextCompleted = new Set(completedLessonsRef.current);
    ids.forEach(id => nextCompleted.delete(id));
    const nextMistakes = new Set(mistakesRef.current);
    ids.forEach(id => nextMistakes.delete(id));

    completedLessonsRef.current = nextCompleted;
    mistakesRef.current = nextMistakes;
    setCompletedLessons(nextCompleted);
    setMistakes(nextMistakes);
    lessonExitSnapshotRef.current = null;
    openLesson(moduleIdx, 0);
  };

  const resultMod        = MODULES[resultModuleIdx];
  const resultTotal      = resultMod.lessons.length;
  const resultMistakeIds = resultMod.lessons.map(l => l.id).filter(id => mistakes.has(id));
  const resultScore      = resultTotal - resultMistakeIds.length;
  const resultXP         = resultMod.lessons.filter(l => !mistakes.has(l.id)).reduce((sum, l) => sum + l.xp, 0);
  const isLastMod        = MODULES.findIndex((module, index) => index > resultModuleIdx && isVisibleModule(module)) === -1;
  const showPathMascotFlight = pathLaunch !== null;
  const pageTransitionCustom = { ...pageTransition, reducedMotion };
  const currentLessonModule = MODULES[lessonTarget.moduleIdx];
  const currentLesson = currentLessonModule?.lessons[Math.min(Math.max(lessonTarget.lessonIdx, 0), currentLessonModule.lessons.length - 1)];
  const lessonFocusHeading = currentLesson ? `Lesson: ${currentLesson.title}` : 'Lesson';

  const handleScreenEntered = (
    enteredView: View,
    transition: PageMotionConfig,
    container: HTMLDivElement | null
  ) => {
    if (!container || enteredView !== viewRef.current || transition.entryId !== currentEntryIdRef.current) return;

    const pendingScroll = pendingScrollRef.current;
    if (pendingScroll?.view === enteredView) {
      window.scrollTo({ top: pendingScroll.top, left: 0, behavior: 'auto' });
      pendingScrollRef.current = null;
    }

    if (!transition.shouldFocusHeading) return;
    const heading =
      container.querySelector<HTMLElement>('h1') ??
      container.querySelector<HTMLElement>('h2, [role="heading"]');
    if (!heading) return;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  };

  return (
    <div style={{ width:'100%', minHeight:'100vh', background:'var(--atl-canvas)', fontFamily:'var(--atl-font-body)', display:'flex', flexDirection:'column' }}>
      {!NO_NAV.includes(view) && (
        <NavBar streak={streak} xp={xp} onLogoClick={() => navigate('home')}
          onHelp={() => { navigate('home'); setShowTour(true); }}/>
      )}

      <div style={{ flex:1, position:'relative' }}>
        <AnimatePresence mode={showPathMascotFlight ? "sync" : "wait"} custom={pageTransitionCustom}>
          {view === 'home' && (
            <Screen key="home" viewName="home" transitionConfig={pageTransition} reducedMotion={reducedMotion} onEntered={handleScreenEntered}>
              <HomeDashboard onNavigate={navigate} completedLessons={completedLessons} xp={xp} streak={streak}/>
            </Screen>
          )}
          {view === 'path' && (
            <Screen key="path" viewName="path" transitionConfig={pageTransition} reducedMotion={reducedMotion} dimmed={showPathMascotFlight} onEntered={handleScreenEntered}>
              <LearningPath
                onNavigate={navigate}
                onOpenLesson={openLesson}
                onOpenGame={openGame}
                onOpenSimulator={openSimulator}
                onCurrentNodeChange={setActivePathNodeId}
                activeNodeId={activePathNodeId}
                completedLessons={completedLessons}
                xp={xp}
                streak={streak}
                activeDates={streakState.activeDates}
                pendingCompletion={pendingNodeCompletion}
                onCompletionContinue={dismissNodeCompletion}
                onCompletionClose={dismissNodeCompletion}
              />
            </Screen>
          )}
          {view === 'lesson' && (
            <Screen key="lesson" viewName="lesson" transitionConfig={pageTransition} reducedMotion={reducedMotion} fallbackHeading={lessonFocusHeading} onEntered={handleScreenEntered}>
              <LessonScreen
                onNavigate={navigate}
                onLessonComplete={handleLessonComplete}
                onMistake={noteMistake}
                target={lessonTarget}
                streak={streak}
                launchReveal={showPathMascotFlight}
              />
            </Screen>
          )}
          {view === 'result' && (
            <Screen key="result" viewName="result" transitionConfig={pageTransition} reducedMotion={reducedMotion} onEntered={handleScreenEntered}>
              <ResultScreen
                onNavigate={navigate}
                moduleNumber={resultModuleIdx + 1}
                moduleTitle={resultMod.title}
                isLastModule={isLastMod}
                score={resultScore}
                total={resultTotal}
                xpEarned={resultXP}
                streak={streak}
                moduleMistakes={resultMistakeIds}
                onRestartModule={() => restartModule(resultModuleIdx)}
              />
            </Screen>
          )}
          {view === 'skill-check' && (
            <Screen key="skill-check" viewName="skill-check" transitionConfig={pageTransition} reducedMotion={reducedMotion} onEntered={handleScreenEntered}>
              <SkillCheckScreen
                onNavigate={navigate}
                onNextModule={goToNextModule}
                moduleNumber={resultModuleIdx + 1}
                moduleTitle={resultMod.title}
                accent={resultMod.accent}
                topics={resultMod.lessons.map(l => l.title)}
                isLastModule={isLastMod}
              />
            </Screen>
          )}
          {view === 'diagrams' && (
            <Screen key="diagrams" viewName="diagrams" transitionConfig={pageTransition} reducedMotion={reducedMotion} onEntered={handleScreenEntered}>
              <ConceptDiagrams onNavigate={navigate} onGameComplete={markGameComplete}/>
            </Screen>
          )}
          {view === 'simulator' && (
            <Screen key="simulator" viewName="simulator" transitionConfig={pageTransition} reducedMotion={reducedMotion} fallbackHeading="API Simulator" onEntered={handleScreenEntered}>
              <APISimulator onClose={() => navigate('path')}/>
            </Screen>
          )}
          {view === 'review' && (
            <Screen key="review" viewName="review" transitionConfig={pageTransition} reducedMotion={reducedMotion} fallbackHeading="Mistakes Review" onEntered={handleScreenEntered}>
              <MistakesReview onNavigate={navigate} mistakes={mistakes}/>
            </Screen>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {showPathMascotFlight && (
          <LessonLaunchTransition
            key={pathLaunch.key}
            seq={pathLaunch.seq}
            originRect={pathLaunch.originRect}
            lessonReady={view !== 'path'}
            onMidpoint={commitPathLaunchMidpoint}
            onComplete={finishPathLaunch}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {lessonExitPromptOpen && (
          <LessonExitDialog onKeepLearning={keepLessonOpen} onQuit={quitLessonToPath} />
        )}
      </AnimatePresence>

      <GuidedTour steps={HOME_TOUR} run={view === 'home' && showTour} onFinish={finishTour}/>
      <Toaster position="top-center" richColors closeButton/>
    </div>
  );
}

function LessonExitDialog({
  onKeepLearning,
  onQuit,
}: {
  onKeepLearning: () => void;
  onQuit: () => void;
}) {
  const keepButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    keepButtonRef.current?.focus({ preventScroll: true });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onKeepLearning();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onKeepLearning]);

  return (
    <motion.div
      key="lesson-exit-dialog"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        display: 'grid',
        placeItems: 'center',
        padding: 18,
        background: 'rgba(0,0,0,.78)',
        backdropFilter: 'blur(1.5px)',
      }}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="lesson-exit-title"
        aria-describedby="lesson-exit-description"
        initial={{ opacity: 0, y: 14, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.97 }}
        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
        style={{
          width: 'min(366px, calc(100vw - 30px))',
          borderRadius: 17,
          background: '#222222',
          color: '#F7F7F7',
          boxShadow: '0 21px 52px rgba(0,0,0,.48), inset 0 1px 0 rgba(255,255,255,.04)',
          padding: '26px 18px 24px',
          textAlign: 'center',
        }}
      >
        <h2
          id="lesson-exit-title"
          style={{
            margin: 0,
            fontFamily: 'var(--atl-font-display)',
            fontSize: 20,
            fontWeight: 850,
            lineHeight: 1.15,
            color: '#FFFFFF',
            letterSpacing: 0,
          }}
        >
          Are you sure?
        </h2>
        <p
          id="lesson-exit-description"
          style={{
            margin: '26px 8px 36px',
            fontFamily: 'var(--atl-font-body)',
            fontSize: 14,
            fontWeight: 750,
            lineHeight: 1.35,
            color: '#F4F4F4',
            letterSpacing: 0,
          }}
        >
          If you quit, you will lose your progress and XP.
        </p>

        <button
          ref={keepButtonRef}
          onClick={onKeepLearning}
          style={{
            width: '100%',
            minHeight: 48,
            border: 'none',
            borderRadius: 999,
            background: '#EEEEEE',
            color: '#090909',
            cursor: 'pointer',
            fontFamily: 'var(--atl-font-body)',
            fontSize: 15,
            fontWeight: 850,
            letterSpacing: 0,
            boxShadow: 'inset 0 -3px 0 rgba(0,0,0,.16), 0 8px 18px rgba(0,0,0,.18)',
          }}
          onMouseEnter={e => {
            e.currentTarget.style.background = '#FFFFFF';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.background = '#EEEEEE';
          }}
          onFocus={e => {
            e.currentTarget.style.outline = '2px solid rgba(255,255,255,.42)';
            e.currentTarget.style.outlineOffset = '3px';
          }}
          onBlur={e => {
            e.currentTarget.style.outline = 'none';
          }}
        >
          Keep learning
        </button>

        <button
          onClick={onQuit}
          style={{
            marginTop: 22,
            border: 'none',
            background: 'transparent',
            color: '#FF7A84',
            cursor: 'pointer',
            fontFamily: 'var(--atl-font-body)',
            fontSize: 15,
            fontWeight: 850,
            letterSpacing: 0,
            padding: '6px 14px',
          }}
          onMouseEnter={e => {
            e.currentTarget.style.color = '#FF9AA2';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.color = '#FF7A84';
          }}
          onFocus={e => {
            e.currentTarget.style.outline = '2px solid rgba(255,122,132,.35)';
            e.currentTarget.style.outlineOffset = '2px';
          }}
          onBlur={e => {
            e.currentTarget.style.outline = 'none';
          }}
        >
          Quit
        </button>
      </motion.div>
    </motion.div>
  );
}

function Screen({
  children,
  viewName,
  transitionConfig,
  reducedMotion,
  fallbackHeading,
  dimmed = false,
  onEntered,
}: {
  children: React.ReactNode;
  viewName: View;
  transitionConfig: PageMotionConfig;
  reducedMotion: boolean;
  fallbackHeading?: string;
  dimmed?: boolean;
  onEntered: (view: View, transition: PageMotionConfig, container: HTMLDivElement | null) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const custom = { ...transitionConfig, reducedMotion };

  return (
    <motion.div
      ref={containerRef}
      data-atl-screen={viewName}
      custom={custom}
      variants={pageMotionVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      transition={pageMotionTransition(transitionConfig, reducedMotion)}
      onAnimationComplete={(definition) => {
        if (definition === 'animate') onEntered(viewName, transitionConfig, containerRef.current);
      }}
      style={{ width:'100%', minHeight:'100%' }}
    >
      {fallbackHeading && (
        <h1 tabIndex={-1} style={visuallyHiddenStyle}>
          {fallbackHeading}
        </h1>
      )}
      <div
        style={{
          opacity: dimmed ? 0.28 : 1,
          transform: dimmed ? 'translateY(-8px) scale(.992)' : 'translateY(0) scale(1)',
          transition: 'opacity .26s ease, transform .26s ease',
          transformOrigin: '50% 20%',
        }}
      >
        {children}
      </div>
    </motion.div>
  );
}

// Gold celebratory card for a badge unlock. It replaces the plain text toast
// with a prize-like card matching the dashboard badge and XP language.
function AchievementToast({ emoji, label }: { emoji: string; label: string }) {
  return (
    <motion.div
      initial={{ scale: 0.5, opacity: 0, y: -14 }}
      animate={{ scale: 1, opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 420, damping: 20 }}
      style={{
        position: 'relative', display: 'flex', alignItems: 'center', gap: 14,
        minWidth: 280, padding: '14px 22px 14px 14px', borderRadius: 20,
        background: 'linear-gradient(135deg,#FFFBEA,#FFE9B8)', border: '2px solid #F4CE7B',
        boxShadow: '0 10px 28px rgba(217,159,10,.3), inset 0 1px 0 rgba(255,255,255,.6)',
        overflow: 'hidden',
      }}
    >
      <motion.div
        aria-hidden="true"
        animate={{ scale: [1, 1.4, 1], opacity: [0.55, 0, 0.55] }}
        transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
        style={{ position: 'absolute', left: 14, top: '50%', width: 54, height: 54, marginTop: -27, borderRadius: '50%', background: 'radial-gradient(circle, rgba(244,206,123,.9), transparent 70%)' }}
      />
      <div style={{
        position: 'relative', width: 54, height: 54, flexShrink: 0, borderRadius: '50%',
        background: 'linear-gradient(140deg,#FFD97A,#F5A623)',
        boxShadow: '0 4px 12px rgba(217,159,10,.4), inset 0 1px 0 rgba(255,255,255,.5)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <span aria-hidden="true" style={{ fontSize: 28, lineHeight: 1 }}>{emoji}</span>
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontFamily: 'var(--atl-font-body)', fontSize: 11, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: '#B4780C' }}>
          Achievement unlocked
        </div>
        <div style={{ fontFamily: 'var(--atl-font-display)', fontSize: 18, fontWeight: 800, color: '#7C4A03', marginTop: 2, letterSpacing: '-0.01em' }}>
          {label}
        </div>
      </div>
    </motion.div>
  );
}
