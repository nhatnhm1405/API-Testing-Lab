import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronLeft, FlaskConical, Gamepad2, Medal, Play, Trophy, Zap } from "lucide-react";
import { MODULES, USER_NAME } from "../data/courseData";
import { motionEasings, useReducedMotionPreference } from "../lib/motion";
import { todayIndex, weekPips } from "../lib/progress";
import { ActiveNodeMascot, type MascotMotionState } from "./ActiveNodeMascot";
import { LearningNodeActionCard, type LearningActionNode } from "./LearningNodeActionCard";
import type { LaunchOriginRect } from "./LessonLaunchTransition";
import { Mascot } from "./Mascot";
import { NodeCompletionSummary } from "./NodeCompletionSummary";
import { useIsMobile } from "./ui/use-mobile";
import type { PendingNodeCompletion } from "../types/lessonSession";

type View = 'home' | 'path' | 'lesson' | 'result' | 'skill-check' | 'diagrams' | 'simulator' | 'review';

interface LearningPathProps {
  onNavigate: (v: View) => void;
  onOpenLesson: (moduleIdx: number, lessonIdx: number, originRect?: LaunchOriginRect) => void;
  onOpenGame: (originRect?: LaunchOriginRect) => void;
  onOpenSimulator: (originRect?: LaunchOriginRect) => void;
  onCurrentNodeChange: (nodeId: string) => void;
  activeNodeId?: string;
  completedLessons: Set<string>;
  xp: number;
  streak: number;
  activeDates: string[];
  pendingCompletion?: PendingNodeCompletion | null;
  onCompletionContinue?: () => void;
  onCompletionClose?: () => void;
}

type NodeStatus = 'completed' | 'current' | 'available' | 'locked';
const GAME_NODE_ID = 'api-pho-game';
const SIMULATOR_NODE_ID = 'api-testing-lab';
const isVisibleModule = (module: (typeof MODULES)[number]) => !module.hidden;
const isMainPathModule = (module: (typeof MODULES)[number]) => isVisibleModule(module) && module.pathPlacement !== 'post-final';

type CourseNode =
  | {
      kind: 'game';
      id: string;
      title: string;
      eyebrow: string;
      accent: string;
      grad: [string, string];
      onClick: (originRect?: LaunchOriginRect) => void;
    }
  | {
      kind: 'simulator';
      id: string;
      title: string;
      eyebrow: string;
      accent: string;
      grad: [string, string];
      onClick: (originRect?: LaunchOriginRect) => void;
    }
  | {
      kind: 'lesson';
      id: string;
      title: string;
      eyebrow: string;
      accent: string;
      grad: [string, string];
      moduleIdx: number;
      lessonIdx: number;
      onClick: (originRect?: LaunchOriginRect) => void;
    };

type LessonCourseNode = Extract<CourseNode, { kind: 'lesson' }>;

type ModuleGroup = {
  id: string;
  number: number;
  title: string;
  accent: string;
  nodes: LessonCourseNode[];
};

type PathJump = {
  seq: number;
  targetNodeId: string;
  accent: string;
  fromRect: LaunchOriginRect;
  toRect: LaunchOriginRect;
};

type CardFrame = {
  left: number;
  width: number;
};

export function LearningPath({
  onNavigate,
  onOpenLesson,
  onOpenGame,
  onOpenSimulator,
  onCurrentNodeChange,
  activeNodeId,
  completedLessons,
  xp,
  streak,
  activeDates,
  pendingCompletion,
  onCompletionContinue,
  onCompletionClose,
}: LearningPathProps) {
  const isMobile = useIsMobile();
  const reducedMotion = useReducedMotionPreference();
  const [activeMascotState, setActiveMascotState] = useState<MascotMotionState>("idle");
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [cardFocusRequest, setCardFocusRequest] = useState(0);
  const [pathJump, setPathJump] = useState<PathJump | null>(null);
  const [recentlyJumpedNodeId, setRecentlyJumpedNodeId] = useState<string | null>(null);
  const [cardFrame, setCardFrame] = useState<CardFrame | null>(null);
  const launchTimeoutsRef = useRef<number[]>([]);
  const launchSeqRef = useRef(0);
  const jumpSeqRef = useRef(0);
  const pathColumnRef = useRef<HTMLDivElement | null>(null);
  const selectedNodeIdRef = useRef<string | null>(null);

  const cancelMascotLaunch = (resetState: boolean) => {
    launchSeqRef.current += 1;
    if (typeof window !== "undefined") {
      launchTimeoutsRef.current.forEach(timeoutId => window.clearTimeout(timeoutId));
    }
    launchTimeoutsRef.current = [];
    if (resetState) {
      setActiveMascotState("idle");
    }
  };

  const cancelPathJump = (resetMascot: boolean) => {
    jumpSeqRef.current += 1;
    setPathJump(null);
    if (resetMascot) setActiveMascotState("idle");
  };

  const allLessonItems: LessonCourseNode[] = MODULES.flatMap((module, moduleIdx) =>
    module.hidden ? [] : module.lessons.map((lesson, lessonIdx) => ({
      kind: 'lesson' as const,
      id: lesson.id,
      title: lesson.title,
      eyebrow: `Module ${moduleIdx + 1}`,
      accent: module.accent,
      grad: module.nodeColor,
      moduleIdx,
      lessonIdx,
      onClick: (originRect) => onOpenLesson(moduleIdx, lessonIdx, originRect),
    }))
  );
  const mainLessonItems = allLessonItems.filter(item => isMainPathModule(MODULES[item.moduleIdx]));
  const postFinalLessonItems = allLessonItems.filter(item => !isMainPathModule(MODULES[item.moduleIdx]));
  const lessonItems = [...mainLessonItems, ...postFinalLessonItems];

  const totalLessons = lessonItems.length;
  const completedCount = lessonItems.filter(item => completedLessons.has(item.id)).length;
  const completion = totalLessons === 0 ? 0 : Math.round((completedCount / totalLessons) * 100);
  const mainTotalLessons = mainLessonItems.length;
  const mainCompletedCount = mainLessonItems.filter(item => completedLessons.has(item.id)).length;
  const mainLessonsDone = mainTotalLessons > 0 && mainCompletedCount === mainTotalLessons;
  const gameDone = completedLessons.has(GAME_NODE_ID) || mainCompletedCount > 0;
  const firstUndoneMainLesson = mainLessonItems.findIndex(item => !completedLessons.has(item.id));
  const currentIndex = !gameDone ? 0 : firstUndoneMainLesson === -1 ? mainLessonItems.length + 1 : firstUndoneMainLesson + 1;

  const nodes: CourseNode[] = [
    {
      kind: 'game',
      id: GAME_NODE_ID,
      title: 'Pho API Game',
      eyebrow: 'Warm-up',
      accent: '#F97316',
      grad: ['#F97316', '#FB923C'],
      onClick: onOpenGame,
    },
    ...mainLessonItems,
    {
      kind: 'simulator',
      id: SIMULATOR_NODE_ID,
      title: 'API Testing Lab',
      eyebrow: 'Final Lab',
      accent: '#0D9488',
      grad: ['#0D9488', '#2DD4BF'],
      onClick: onOpenSimulator,
    },
    ...postFinalLessonItems,
  ];
  const activeIndex = activeNodeId ? nodes.findIndex(node => node.id === activeNodeId) : -1;
  const fallbackCurrentNodeId = currentIndex >= 0 ? nodes[currentIndex]?.id : undefined;
  const currentNodeId = activeIndex >= 0 ? nodes[activeIndex].id : fallbackCurrentNodeId;
  const displayCurrentIndex = activeIndex >= 0 ? activeIndex : currentIndex;
  const nodeIndexById = new Map(nodes.map((node, index) => [node.id, index]));
  const gameNode = nodes[0];
  const simulatorNode = nodes.find(node => node.kind === 'simulator');
  const selectedNode = selectedNodeId ? nodes.find(node => node.id === selectedNodeId) : undefined;
  const selectedNodeIsCurrent = selectedNode !== undefined && selectedNode.id === currentNodeId;
  const hasFloatingCard = Boolean(selectedNode || pendingCompletion);
  const portalRoot = typeof document === 'undefined' ? null : document.body;
  const mainModuleGroups: ModuleGroup[] = MODULES
    .map((module, moduleIdx) => ({
      id: module.id,
      number: moduleIdx + 1,
      title: module.title,
      accent: module.accent,
      nodes: mainLessonItems.filter(item => item.moduleIdx === moduleIdx),
    }))
    .filter(group => group.nodes.length > 0);
  const postFinalModuleGroups: ModuleGroup[] = MODULES
    .map((module, moduleIdx) => ({
      id: module.id,
      number: moduleIdx + 1,
      title: module.title,
      accent: module.accent,
      nodes: postFinalLessonItems.filter(item => item.moduleIdx === moduleIdx),
    }))
    .filter(group => group.nodes.length > 0);
  const lanePattern = isMobile ? [0, 26, 52, 26] : [0, 52, 104, 52];
  const nodeColumnWidth = isMobile ? 108 : 126;
  const moduleHeaderCenterX = lanePattern[2] + nodeColumnWidth / 2;
  const learningPathStyle = {
    minHeight: '100%',
    background: 'var(--atl-canvas)',
    '--app-header-height': '60px',
    '--module-sticky-gap': isMobile ? '12px' : '16px',
    '--module-sticky-top': 'calc(var(--app-header-height) + var(--module-sticky-gap))',
  } as CSSProperties;

  useEffect(() => {
    cancelMascotLaunch(true);

    return () => cancelMascotLaunch(false);
  }, [displayCurrentIndex]);

  useEffect(() => {
    selectedNodeIdRef.current = selectedNodeId;
  }, [selectedNodeId]);

  useEffect(() => {
    if (!selectedNodeId) return;
    if (!nodes.some(node => node.id === selectedNodeId)) {
      setSelectedNodeId(null);
    }
  }, [nodes, selectedNodeId]);

  useEffect(() => () => {
    jumpSeqRef.current += 1;
    launchSeqRef.current += 1;
  }, []);

  const measureCardFrame = () => {
    if (typeof window === "undefined") return;
    const rect = pathColumnRef.current?.getBoundingClientRect();
    if (!rect) return;
    setCardFrame({
      left: rect.left + rect.width / 2,
      width: Math.min(rect.width, window.innerWidth - 24),
    });
  };

  useEffect(() => {
    if (!hasFloatingCard) return undefined;
    measureCardFrame();
    if (typeof window === "undefined") return undefined;

    const handleResize = () => measureCardFrame();
    const handleScroll = () => measureCardFrame();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      if (selectedNodeIdRef.current) {
        closeActionCard(true);
      } else {
        continueCompletionSummary();
      }
    };
    const handlePointerDown = (event: PointerEvent) => {
      if (!selectedNodeIdRef.current) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest("[data-learning-node-action-card]")) return;
      if (target.closest("[data-node-completion-summary]")) return;
      if (target.closest("[data-path-node-id]")) return;
      closeActionCard(false);
    };

    window.addEventListener("resize", handleResize);
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("pointerdown", handlePointerDown);

    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [hasFloatingCard, onCompletionClose]);

  useEffect(() => {
    if (!pendingCompletion || typeof document === "undefined") return;

    window.requestAnimationFrame(() => {
      document
        .querySelector<HTMLElement>(`[data-path-node-id="${pendingCompletion.nodeId}"]`)
        ?.scrollIntoView({ block: "center", inline: "nearest", behavior: "auto" });
      measureCardFrame();
    });
  }, [pendingCompletion]);

  const setMascotEngaged = (engaged: boolean) => {
    setActiveMascotState(current => {
      if (current === "preparing" || current === "launching") return current;
      return engaged ? "hover" : "idle";
    });
  };

  function closeActionCard(restoreFocus: boolean) {
    const nodeIdToRestore = selectedNodeIdRef.current;
    setSelectedNodeId(null);
    if (!restoreFocus || !nodeIdToRestore || typeof document === "undefined") return;

    window.requestAnimationFrame(() => {
      document
        .querySelector<HTMLButtonElement>(`[data-path-node-button-id="${nodeIdToRestore}"]`)
        ?.focus({ preventScroll: true });
    });
  }

  const readLaunchOriginRect = (nodeId: string): LaunchOriginRect | undefined => {
    if (typeof document === "undefined") return undefined;
    const mascot = document.querySelector<HTMLElement>(`[data-active-node-mascot="${nodeId}"]`);
    const nodeButton = document.querySelector<HTMLElement>(`[data-path-node-button-id="${nodeId}"]`);
    const fallbackNode = document.querySelector<HTMLElement>(`[data-path-node-id="${nodeId}"]`);
    const rect = (mascot ?? nodeButton ?? fallbackNode)?.getBoundingClientRect();
    if (!rect) return undefined;
    return {
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
    };
  };

  const handleNodeSelect = (node: CourseNode, status: NodeStatus, focusAction: boolean) => {
    if (status === "locked") return;
    cancelMascotLaunch(false);
    cancelPathJump(false);
    setSelectedNodeId(node.id);
    measureCardFrame();
    if (focusAction) setCardFocusRequest(request => request + 1);
  };

  const startNode = (node: CourseNode) => {
    if (pathJump) return;
    if (node.kind === "simulator" && !mainLessonsDone) return;

    closeActionCard(false);
    const originRect = readLaunchOriginRect(node.id);

    if (node.kind === "simulator") {
      cancelMascotLaunch(false);
      node.onClick(originRect);
      return;
    }

    if (activeMascotState === "preparing" || activeMascotState === "launching") return;

    cancelMascotLaunch(false);
    const launchSeq = launchSeqRef.current;
    const schedule = (callback: () => void, delay: number) => {
      if (typeof window === "undefined") {
        callback();
        return;
      }

      const timeoutId = window.setTimeout(() => {
        if (launchSeqRef.current !== launchSeq) return;
        callback();
      }, delay);
      launchTimeoutsRef.current.push(timeoutId);
    };

    setActiveMascotState("preparing");
    schedule(() => setActiveMascotState("launching"), reducedMotion ? 0 : 120);
    schedule(() => node.onClick(originRect), 0);
  };

  const jumpToSelectedNode = () => {
    if (!selectedNode || selectedNode.id === currentNodeId) return;
    if (selectedNode.kind === "simulator" && !mainLessonsDone) return;

    const currentRect = currentNodeId ? readLaunchOriginRect(currentNodeId) : undefined;
    const targetRect = readLaunchOriginRect(selectedNode.id);
    cancelMascotLaunch(false);
    cancelPathJump(false);

    if (!currentRect || !targetRect) {
      onCurrentNodeChange(selectedNode.id);
      setActiveMascotState("idle");
      return;
    }

    const seq = jumpSeqRef.current;
    setActiveMascotState("hidden");
    setPathJump({
      seq,
      targetNodeId: selectedNode.id,
      accent: selectedNode.accent,
      fromRect: currentRect,
      toRect: targetRect,
    });
  };

  const finishPathJump = (seq: number, targetNodeId: string) => {
    if (seq !== jumpSeqRef.current) return;
    onCurrentNodeChange(targetNodeId);
    setPathJump(null);
    setActiveMascotState("idle");
    setRecentlyJumpedNodeId(targetNodeId);

    if (typeof window === "undefined") return;
    window.setTimeout(() => {
      if (jumpSeqRef.current === seq) setRecentlyJumpedNodeId(null);
    }, 720);
  };

  function continueCompletionSummary() {
    if (!pendingCompletion) return;
    const targetNodeId = pendingCompletion.nextNodeId;
    onCompletionContinue?.();

    if (!targetNodeId || targetNodeId === currentNodeId) {
      if (targetNodeId) onCurrentNodeChange(targetNodeId);
      return;
    }

    const targetNode = nodes.find(node => node.id === targetNodeId);
    const currentRect = readLaunchOriginRect(pendingCompletion.nodeId) ?? (currentNodeId ? readLaunchOriginRect(currentNodeId) : undefined);
    const targetRect = readLaunchOriginRect(targetNodeId);
    cancelMascotLaunch(false);
    cancelPathJump(false);

    if (!targetNode || !currentRect || !targetRect) {
      onCurrentNodeChange(targetNodeId);
      setRecentlyJumpedNodeId(targetNodeId);
      window.setTimeout(() => setRecentlyJumpedNodeId(null), 720);
      return;
    }

    const seq = jumpSeqRef.current;
    setActiveMascotState("hidden");
    setPathJump({
      seq,
      targetNodeId,
      accent: targetNode.accent,
      fromRect: currentRect,
      toRect: targetRect,
    });
  }

  const renderPathNode = (node: CourseNode) => {
    const index = nodeIndexById.get(node.id);
    if (index === undefined) return null;

    const completed = node.kind === 'game' ? gameDone : node.kind === 'lesson' ? completedLessons.has(node.id) : false;
    const isCurrent = node.id === currentNodeId;
    const isSelected = node.id === selectedNodeId;
    const isDisabled = node.kind === 'simulator' && !mainLessonsDone;
    const status: NodeStatus =
      isDisabled ? 'locked' : isCurrent ? 'current' : completed ? 'completed' : 'available';

    return (
      <motion.div
        key={node.id}
        initial={reducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.22 }}
        transition={{
          duration: reducedMotion ? 0 : 0.28,
          delay: reducedMotion ? 0 : Math.min(index * 0.025, 0.32),
          ease: 'easeOut',
        }}
      >
        <PathNode
          node={node}
          index={index}
          total={nodes.length}
          status={status}
          completed={completed}
          current={isCurrent}
          selected={isSelected}
          disabled={isDisabled}
          highlighted={recentlyJumpedNodeId === node.id}
          mascotState={isCurrent && !pathJump ? activeMascotState : "hidden"}
          onSelect={(focusAction) => handleNodeSelect(node, status, focusAction)}
          onCurrentEngagementChange={isCurrent && !pathJump ? setMascotEngaged : undefined}
        />
      </motion.div>
    );
  };

  return (
    <div style={learningPathStyle}>
      <div style={{ maxWidth: 1160, margin: '0 auto', padding: isMobile ? '16px 16px 0' : '20px 24px 0' }}>
        <button
          onClick={() => onNavigate('home')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 7,
            background: 'var(--atl-surface)',
            border: '1.5px solid var(--atl-hairline)',
            borderRadius: 100,
            padding: '8px 14px 8px 10px',
            cursor: 'pointer',
            fontFamily: 'var(--atl-font-body)',
            fontSize: 13,
            fontWeight: 700,
            color: 'var(--atl-ink-soft)',
            boxShadow: '0 1px 3px rgba(28,27,42,.05)',
          }}
        >
          <ChevronLeft size={16} strokeWidth={2.5} /> Home
        </button>
      </div>

      <div
        style={{
          maxWidth: 1160,
          margin: '0 auto',
          padding: isMobile ? '16px 16px 48px' : '20px 24px 64px',
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr' : '350px minmax(0, 1fr)',
          gap: isMobile ? 18 : 38,
          alignItems: 'start',
        }}
      >
        <aside style={{ position: isMobile ? 'static' : 'sticky', top: 82, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <WelcomeCard completedCount={completedCount} totalLessons={totalLessons} completion={completion} xp={xp} />
          <StreakCard streak={streak} xp={xp} activeDates={activeDates} />
          <Leaderboard xp={xp} completedCount={completedCount} />
        </aside>

        <section style={{ minWidth: 0 }}>
          <PathHeader
            totalLessons={totalLessons}
            mainTotalLessons={mainTotalLessons}
            completedCount={completedCount}
            completion={completion}
          />
          <div
            ref={pathColumnRef}
            style={{
              width: '100%',
              maxWidth: isMobile ? 360 : 510,
              margin: isMobile ? '0 auto' : '0 0 0 auto',
              padding: isMobile
                ? `82px 0 ${hasFloatingCard ? 174 : 8}px`
                : `96px 0 ${hasFloatingCard ? 184 : 10}px`,
            }}
          >
            {gameNode && renderPathNode(gameNode)}
            {mainModuleGroups.map(group => (
              <ModuleSection
                key={group.id}
                moduleNumber={group.number}
                title={group.title}
                accent={group.accent}
                anchorCenterX={moduleHeaderCenterX}
              >
                {group.nodes.map(renderPathNode)}
              </ModuleSection>
            ))}
            {simulatorNode && renderPathNode(simulatorNode)}
            {postFinalModuleGroups.map(group => (
              <ModuleSection
                key={group.id}
                moduleNumber={group.number}
                title={group.title}
                accent={group.accent}
                anchorCenterX={moduleHeaderCenterX}
              >
                {group.nodes.map(renderPathNode)}
              </ModuleSection>
            ))}
          </div>

          {portalRoot && createPortal(
            <>
              <AnimatePresence>
                {selectedNode && !pendingCompletion && (
                  <div
                    key="learning-node-action-card-frame"
                    style={{
                      position: 'fixed',
                      left: cardFrame ? cardFrame.left : '50%',
                      bottom: isMobile ? 12 : 18,
                      width: cardFrame ? cardFrame.width : 'min(430px, calc(100vw - 24px))',
                      maxWidth: isMobile ? 'calc(100vw - 24px)' : 430,
                      transform: 'translateX(-50%)',
                      zIndex: 42,
                      pointerEvents: 'none',
                    }}
                  >
                    <LearningNodeActionCard
                      node={selectedNode as LearningActionNode}
                      isCurrent={selectedNodeIsCurrent}
                      focusRequest={cardFocusRequest}
                      onStart={() => startNode(selectedNode)}
                      onJumpHere={jumpToSelectedNode}
                    />
                  </div>
                )}
              </AnimatePresence>

              <AnimatePresence>
                {pendingCompletion && (
                  <div
                    key="node-completion-summary-frame"
                    style={{
                      position: 'fixed',
                      left: cardFrame ? cardFrame.left : '50%',
                      bottom: isMobile ? 12 : 18,
                      width: cardFrame ? cardFrame.width : 'min(430px, calc(100vw - 24px))',
                      maxWidth: isMobile ? 'calc(100vw - 24px)' : 430,
                      transform: 'translateX(-50%)',
                      zIndex: 43,
                      pointerEvents: 'none',
                    }}
                  >
                    <NodeCompletionSummary
                      result={pendingCompletion}
                      onContinue={continueCompletionSummary}
                      onClose={continueCompletionSummary}
                    />
                  </div>
                )}
              </AnimatePresence>

              <AnimatePresence>
                {pathJump && (
                  <PathJumpMascot
                    key={pathJump.seq}
                    jump={pathJump}
                    reducedMotion={reducedMotion}
                    onComplete={finishPathJump}
                  />
                )}
              </AnimatePresence>
            </>,
            portalRoot
          )}
        </section>
      </div>
    </div>
  );
}

function rectCenter(rect: LaunchOriginRect) {
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
}

function PathJumpMascot({
  jump,
  reducedMotion,
  onComplete,
}: {
  jump: PathJump;
  reducedMotion: boolean;
  onComplete: (seq: number, targetNodeId: string) => void;
}) {
  const size = 64;
  const from = rectCenter(jump.fromRect);
  const to = rectCenter(jump.toRect);
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  const duration = reducedMotion ? 0.08 : Math.min(0.82, Math.max(0.58, distance / 880));
  const arcLift = Math.min(150, Math.max(54, distance * 0.22));
  const midX = from.x + (to.x - from.x) * 0.52;
  const midY = Math.min(from.y, to.y) - arcLift;

  return (
    <motion.div
      aria-hidden
      initial={{ opacity: 1 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 41,
        pointerEvents: 'none',
      }}
    >
      <motion.div
        initial={{
          x: from.x - size / 2,
          y: from.y - size / 2 + 5,
          scaleX: 1.04,
          scaleY: 0.88,
          rotate: 0,
        }}
        animate={{
          x: [
            from.x - size / 2,
            from.x - size / 2,
            midX - size / 2,
            to.x - size / 2,
            to.x - size / 2,
          ],
          y: [
            from.y - size / 2 + 5,
            from.y - size / 2 - 10,
            midY - size / 2,
            to.y - size / 2 - 9,
            to.y - size / 2,
          ],
          scaleX: [1.04, 0.96, 1, 1.02, 1],
          scaleY: [0.88, 1.06, 1, 0.94, 1],
          rotate: [0, -4, 7, -2, 0],
        }}
        transition={{
          duration,
          times: [0, 0.16, 0.58, 0.86, 1],
          ease: motionEasings.enter,
        }}
        onAnimationComplete={() => onComplete(jump.seq, jump.targetNodeId)}
        style={{
          position: 'fixed',
          left: 0,
          top: 0,
          width: size,
          height: size,
          transformOrigin: '50% 86%',
          filter: `drop-shadow(0 10px 16px ${jump.accent}26)`,
        }}
      >
        <motion.span
          animate={{
            opacity: [0.2, 0.08, 0.2],
            scaleX: [1.08, 0.62, 1],
          }}
          transition={{ duration, times: [0, 0.58, 1], ease: 'easeInOut' }}
          style={{
            position: 'absolute',
            left: '24%',
            right: '24%',
            bottom: -3,
            height: 7,
            borderRadius: 999,
            background: 'rgba(20,24,38,.22)',
            filter: 'blur(2px)',
          }}
        />
        <Mascot state="idle" size="sm" animated={false} />
      </motion.div>
    </motion.div>
  );
}

function WelcomeCard({
  completedCount,
  totalLessons,
  completion,
  xp,
}: {
  completedCount: number;
  totalLessons: number;
  completion: number;
  xp: number;
}) {
  const initials = USER_NAME.split(' ').map(word => word[0]).slice(0, 2).join('').toUpperCase();

  return (
    <div
      style={{
        background: 'var(--atl-surface)',
        borderRadius: 22,
        border: '1.5px solid var(--atl-hairline)',
        boxShadow: '0 1px 2px rgba(28,27,42,.05), 0 10px 28px rgba(28,27,42,.06)',
        padding: 22,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div
          aria-hidden="true"
          style={{
            width: 50,
            height: 50,
            flexShrink: 0,
            borderRadius: '50%',
            background: 'linear-gradient(135deg,#2E5BFF,#8B5CF6)',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: 'var(--atl-font-display)',
            fontSize: 18,
            fontWeight: 800,
            letterSpacing: '.02em',
            boxShadow: '0 6px 16px rgba(94,60,255,.35), inset 0 1px 0 rgba(255,255,255,.3)',
          }}
        >
          {initials}
        </div>
        <div style={{ minWidth: 0 }}>
          <h2
            style={{
              fontFamily: 'var(--atl-font-display)',
              fontSize: 24,
              fontWeight: 800,
              color: 'var(--atl-ink)',
              margin: 0,
              letterSpacing: '-0.02em',
              lineHeight: 1.1,
            }}
          >
            Welcome, {USER_NAME}
          </h2>
          <p
            style={{
              fontFamily: 'var(--atl-font-body)',
              fontSize: 13,
              fontWeight: 600,
              color: 'var(--atl-ink-soft)',
              margin: '6px 0 0',
              lineHeight: 1.35,
            }}
          >
            {completedCount}/{totalLessons} lessons completed
          </p>
        </div>
      </div>

      <div style={{ marginTop: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 7 }}>
          <span style={{ fontFamily: 'var(--atl-font-body)', fontSize: 12, fontWeight: 800, color: 'var(--atl-ink-soft)' }}>
            Course progress
          </span>
          <span style={{ fontFamily: 'var(--atl-font-display)', fontSize: 16, fontWeight: 800, color: '#2E5BFF' }}>
            {completion}%
          </span>
        </div>
        <div style={{ height: 10, borderRadius: 100, background: 'var(--atl-sunken)', overflow: 'hidden' }}>
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${completion}%` }}
            transition={{ duration: 0.55, ease: 'easeOut' }}
            style={{ height: '100%', borderRadius: 100, background: 'linear-gradient(90deg,#2E5BFF,#8B5CF6)' }}
          />
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 18 }}>
        <MiniStat icon={<Trophy size={15} />} label="XP" value={`${xp}`} />
        <MiniStat icon={<Gamepad2 size={15} />} label="Game node" value="First" />
      </div>
    </div>
  );
}

function StreakCard({ streak, xp, activeDates }: { streak: number; xp: number; activeDates: string[] }) {
  const pips = weekPips(activeDates);
  const todayIdx = todayIndex();
  const days = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

  return (
    <div
      style={{
        background: 'var(--atl-surface)',
        borderRadius: 22,
        border: '1.5px solid var(--atl-hairline)',
        boxShadow: '0 1px 2px rgba(28,27,42,.05), 0 10px 28px rgba(28,27,42,.06)',
        padding: 22,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 14 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontFamily: 'var(--atl-font-display)', fontSize: 40, fontWeight: 800, color: 'var(--atl-ink)', lineHeight: 1 }}>
              {streak}
            </span>
            <Zap size={26} fill="var(--atl-streak)" color="var(--atl-streak)" strokeWidth={0} />
          </div>
          <p style={{ fontFamily: 'var(--atl-font-body)', fontSize: 13, fontWeight: 600, color: 'var(--atl-ink-soft)', margin: '8px 0 0' }}>
            day streak - keep it going
          </p>
        </div>
        <span
          style={{
            fontFamily: 'var(--atl-font-body)',
            fontSize: 12,
            fontWeight: 700,
            color: '#5A700A',
            background: 'linear-gradient(135deg,#F9FCE4,#F0FAB8)',
            border: '1.5px solid #D9EF6A',
            borderRadius: 100,
            padding: '5px 11px',
          }}
        >
          {xp} XP
        </span>
      </div>

      <div style={{ display: 'flex', gap: 6 }}>
        {days.map((day, i) => {
          const today = i === todayIdx;
          const filled = pips[i];
          return (
            <div key={`${day}-${i}`} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
              <div
                style={{
                  width: '100%',
                  aspectRatio: '1',
                  maxWidth: 30,
                  borderRadius: '50%',
                  background: filled ? (today ? 'linear-gradient(135deg,#B9E534,#8DC21A)' : '#EAF5C3') : 'var(--atl-sunken)',
                  border: today ? '2px solid #A0C828' : 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {filled && <Zap size={11} fill={today ? '#fff' : '#8DC21A'} color={today ? '#fff' : '#8DC21A'} strokeWidth={0} />}
              </div>
              <span style={{ fontFamily: 'var(--atl-font-body)', fontSize: 10, fontWeight: 700, color: today ? '#5A700A' : 'var(--atl-ink-faint)' }}>
                {day}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Leaderboard({ xp, completedCount }: { xp: number; completedCount: number }) {
  const rows = [
    { name: USER_NAME, xp, completed: completedCount, current: true },
    { name: 'API Sprinter', xp: 360, completed: 16 },
    { name: 'Bug Hunter', xp: 275, completed: 13 },
    { name: 'Status Master', xp: 190, completed: 9 },
    { name: 'Request Rookie', xp: 90, completed: 4 },
  ].sort((a, b) => b.xp - a.xp || b.completed - a.completed);

  return (
    <div
      style={{
        background: 'var(--atl-surface)',
        borderRadius: 22,
        border: '1.5px solid var(--atl-hairline)',
        boxShadow: '0 1px 2px rgba(28,27,42,.05), 0 10px 28px rgba(28,27,42,.06)',
        padding: 18,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <div>
          <h3 style={{ fontFamily: 'var(--atl-font-display)', fontSize: 17, fontWeight: 800, color: 'var(--atl-ink)', margin: 0 }}>
            Leaderboard
          </h3>
          <p style={{ fontFamily: 'var(--atl-font-body)', fontSize: 12, fontWeight: 600, color: 'var(--atl-ink-soft)', margin: '4px 0 0' }}>
            Ranked by local XP
          </p>
        </div>
        <Medal size={22} color="#F59E0B" />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {rows.map((row, idx) => (
          <div
            key={row.name}
            style={{
              display: 'grid',
              gridTemplateColumns: '34px minmax(0,1fr) auto',
              alignItems: 'center',
              gap: 10,
              borderRadius: 14,
              border: row.current ? '1.5px solid #BFDBFE' : '1.5px solid var(--atl-hairline)',
              background: row.current ? '#EFF6FF' : 'var(--atl-canvas)',
              padding: '9px 10px',
            }}
          >
            <div
              style={{
                width: 30,
                height: 30,
                borderRadius: '50%',
                background: idx === 0 ? 'linear-gradient(135deg,#FACC15,#F59E0B)' : 'var(--atl-sunken)',
                color: idx === 0 ? '#fff' : 'var(--atl-ink-soft)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: 'var(--atl-font-display)',
                fontSize: 13,
                fontWeight: 800,
              }}
            >
              {idx + 1}
            </div>
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontFamily: 'var(--atl-font-body)',
                  fontSize: 13,
                  fontWeight: 800,
                  color: 'var(--atl-ink)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {row.name}
              </div>
              <div style={{ fontFamily: 'var(--atl-font-body)', fontSize: 11, fontWeight: 600, color: 'var(--atl-ink-soft)' }}>
                {row.completed} lessons
              </div>
            </div>
            <div style={{ fontFamily: 'var(--atl-font-display)', fontSize: 14, fontWeight: 800, color: row.current ? '#2E5BFF' : 'var(--atl-ink)' }}>
              {row.xp}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function PathHeader({
  totalLessons,
  mainTotalLessons,
  completedCount,
  completion,
}: {
  totalLessons: number;
  mainTotalLessons: number;
  completedCount: number;
  completion: number;
}) {
  return (
    <div
      style={{
        background: 'var(--atl-surface)',
        border: '1.5px solid var(--atl-hairline)',
        borderRadius: 24,
        padding: '22px 24px',
        boxShadow: '0 1px 2px rgba(28,27,42,.05), 0 14px 34px rgba(28,27,42,.07)',
      }}
    >
      <span
        style={{
          fontFamily: 'var(--atl-font-body)',
          fontSize: 11,
          fontWeight: 800,
          letterSpacing: '.12em',
          textTransform: 'uppercase',
          color: '#2E5BFF',
        }}
      >
        Course path
      </span>
      <h1
        style={{
          fontFamily: 'var(--atl-font-display)',
          fontSize: 'clamp(26px,4vw,36px)',
          fontWeight: 800,
          color: 'var(--atl-ink)',
          margin: '5px 0 8px',
          letterSpacing: '-0.03em',
          lineHeight: 1.08,
        }}
      >
        API Testing Journey
      </h1>
      <p
        style={{
          fontFamily: 'var(--atl-font-body)',
          fontSize: 14,
          fontWeight: 600,
          color: 'var(--atl-ink-soft)',
          margin: 0,
          lineHeight: 1.45,
        }}
      >
        Start with the game, finish {mainTotalLessons} API lessons, then unlock the final API Testing Lab. You have completed {completedCount}/{totalLessons} lessons ({completion}%).
      </p>
    </div>
  );
}

function ModuleSection({
  moduleNumber,
  title,
  accent,
  anchorCenterX,
  children,
}: {
  moduleNumber: number;
  title: string;
  accent: string;
  anchorCenterX: number;
  children: React.ReactNode;
}) {
  const isMobile = useIsMobile();

  return (
    <section
      aria-labelledby={`learning-path-module-${moduleNumber}`}
      style={{
        position: 'relative',
        marginTop: isMobile ? 18 : 24,
        paddingBottom: isMobile ? 8 : 14,
      }}
    >
      <StickyModuleHeader
        id={`learning-path-module-${moduleNumber}`}
        moduleNumber={moduleNumber}
        title={title}
        accent={accent}
        anchorCenterX={anchorCenterX}
      />
      <div style={{ paddingTop: isMobile ? 42 : 50 }}>
        {children}
      </div>
    </section>
  );
}

function StickyModuleHeader({
  id,
  moduleNumber,
  title,
  accent,
  anchorCenterX,
}: {
  id: string;
  moduleNumber: number;
  title: string;
  accent: string;
  anchorCenterX: number;
}) {
  const isMobile = useIsMobile();

  return (
    <div
      style={{
        position: 'sticky',
        top: 'var(--module-sticky-top)',
        zIndex: 18,
        marginBottom: isMobile ? 0 : 2,
      }}
    >
      <div
        aria-label={`Module ${moduleNumber}: ${title}`}
        style={{
          width: isMobile ? 'min(360px, calc(100vw - 24px))' : 510,
          position: 'relative',
          left: isMobile ? '50%' : anchorCenterX,
          transform: 'translateX(-50%)',
          padding: isMobile ? '13px 16px' : '15px 22px',
          borderRadius: 22,
          border: `2px solid ${accent}7A`,
          background: 'linear-gradient(180deg,#252A33 0%,#191D24 100%)',
          boxShadow: `0 14px 30px rgba(28,27,42,.18), 0 0 0 1px ${accent}1F inset`,
          display: 'grid',
          gridTemplateColumns: '1fr',
          alignItems: 'center',
          gap: 0,
        }}
      >
        <div style={{ minWidth: 0, textAlign: 'center' }}>
          <div
            style={{
              fontFamily: 'var(--atl-font-body)',
              fontSize: 11,
              fontWeight: 900,
              letterSpacing: '.04em',
              textTransform: 'uppercase',
              color: accent,
              marginBottom: 5,
            }}
          >
            Module {moduleNumber}
          </div>
          <h2
            id={id}
            style={{
              fontFamily: 'var(--atl-font-display)',
              fontSize: isMobile ? 15 : 17,
              fontWeight: 850,
              color: '#F8FAFC',
              lineHeight: 1.2,
              letterSpacing: 0,
              overflowWrap: 'anywhere',
              margin: 0,
            }}
          >
            {title}
          </h2>
        </div>
      </div>
    </div>
  );
}

function PathNode({
  node,
  index,
  total,
  completed,
  current,
  selected,
  disabled,
  highlighted,
  mascotState,
  onSelect,
  onCurrentEngagementChange,
}: {
  node: CourseNode;
  index: number;
  total: number;
  status: NodeStatus;
  completed: boolean;
  current: boolean;
  selected: boolean;
  disabled: boolean;
  highlighted: boolean;
  mascotState: MascotMotionState;
  onSelect: (focusAction: boolean) => void;
  onCurrentEngagementChange?: (engaged: boolean) => void;
}) {
  const isMobile = useIsMobile();
  const [isNodeFocused, setIsNodeFocused] = useState(false);
  const [isLabelFocused, setIsLabelFocused] = useState(false);
  const isDone = completed;
  const isCurrent = current;
  const muted = disabled;
  const nodeNumber = node.kind === 'lesson' ? node.lessonIdx + 1 : 0;
  const nodeBadge = node.kind === 'game' ? 'G' : node.kind === 'simulator' ? <FlaskConical size={13} strokeWidth={2.7} /> : nodeNumber;
  const lanePattern = isMobile ? [0, 26, 52, 26] : [0, 52, 104, 52];
  const laneOffset = lanePattern[index % lanePattern.length];
  const nextLaneOffset = index < total - 1 ? lanePattern[(index + 1) % lanePattern.length] : laneOffset;
  const laneDelta = nextLaneOffset - laneOffset;
  const nodeColumnWidth = isMobile ? 108 : 126;
  const nodeCenterX = nodeColumnWidth / 2;
  const connectorDrop = isMobile ? 74 : 80;
  const connectorLength = Math.sqrt(laneDelta * laneDelta + connectorDrop * connectorDrop);
  const connectorAngle = Math.atan2(connectorDrop, laneDelta || 0.01) * (180 / Math.PI);
  const horizontalNudge = 0;
  const connectorDone = isDone;
  const completedStart = node.kind === 'game' ? node.grad[0] : '#22C55E';
  const completedEnd = node.kind === 'game' ? node.grad[1] : '#8FE34A';
  const completedLedge = node.kind === 'game' ? node.accent : '#1FA854';
  const completedGlow = node.kind === 'game' ? node.accent : '#22C55E';
  const topBackground = isDone
    ? `radial-gradient(80% 70% at 50% 18%, rgba(255,255,255,.42), rgba(255,255,255,0) 58%), linear-gradient(180deg, ${completedEnd} 0%, ${completedStart} 88%)`
    : isCurrent
    ? 'radial-gradient(80% 75% at 50% 18%, #FFFFFF 0%, #F4F8FF 56%, #DCE8FF 100%)'
    : 'linear-gradient(180deg,#475061 0%,#303846 100%)';
  const ledgeBackground = isDone
    ? `linear-gradient(180deg, ${completedStart} 0%, ${completedLedge} 42%, #14783F 100%)`
    : isCurrent
    ? `linear-gradient(180deg, ${node.grad[1]} 0%, ${node.grad[0]} 60%, #1E40AF 100%)`
    : 'linear-gradient(180deg,#303846 0%,#252D39 100%)';
  const glow = isDone
    ? `0 18px 34px ${completedGlow}40, 0 6px 14px rgba(28,27,42,.12)`
    : isCurrent
    ? `0 18px 44px ${node.accent}42, 0 0 30px ${node.accent}30`
    : '0 10px 18px rgba(28,27,42,.12)';

  return (
    <div
      data-path-node-id={node.id}
      style={{
        position: 'relative',
        overflow: 'visible',
        marginLeft: laneOffset,
        width: isMobile ? `calc(100% - ${laneOffset}px)` : 390,
        display: 'grid',
        gridTemplateColumns: `${nodeColumnWidth}px minmax(0,1fr)`,
        gap: 14,
        minHeight: isMobile ? 148 : 152,
        alignItems: 'start',
      }}
    >
      {index < total - 1 && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: nodeCenterX,
            top: 72,
            width: connectorLength,
            height: 5,
            borderRadius: 100,
            overflow: 'hidden',
            transformOrigin: '0 50%',
            transform: `rotate(${connectorAngle}deg)`,
            background: 'linear-gradient(90deg, var(--atl-hairline), rgba(236,232,225,.26))',
            zIndex: 0,
          }}
        >
          {connectorDone && (
            <motion.span
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.36, ease: 'easeOut' }}
              style={{
                position: 'absolute',
                inset: 0,
                borderRadius: 100,
                background: `linear-gradient(90deg, ${node.accent}66, ${node.accent}20)`,
                transformOrigin: '0 50%',
              }}
            />
          )}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', position: 'relative' }}>
        <motion.div
          initial={false}
          animate={isCurrent ? { opacity: 0.44, scale: 1.02 } : { opacity: isDone ? 0.32 : 0.16, scale: 1 }}
          transition={{ duration: 0.24, ease: 'easeOut' }}
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 26,
            left: '50%',
            width: 112,
            height: 52,
            transform: `translateX(calc(-50% + ${horizontalNudge}px))`,
            borderRadius: '50%',
            background: isCurrent
              ? `radial-gradient(closest-side, ${node.accent}55, ${node.accent}00)`
              : isDone
              ? `radial-gradient(closest-side, ${node.accent}38, ${node.accent}00)`
              : 'radial-gradient(closest-side, rgba(28,27,42,.14), rgba(28,27,42,0))',
            filter: 'blur(3px)',
            pointerEvents: 'none',
          }}
        />

        {isCurrent && (
          <ActiveNodeMascot
            nodeId={node.id}
            state={mascotState}
            size={isMobile ? 52 : 64}
            floatGap={0}
            style={{
              position: 'absolute',
              left: '50%',
              top: isMobile ? -34 : -42,
              transform: 'translateX(-50%)',
              zIndex: 6,
              filter: `drop-shadow(0 8px 12px ${node.accent}22)`,
            }}
          />
        )}

        <motion.button
          whileHover={{ y: isCurrent ? -2 : -1, scale: isCurrent ? 1.01 : 1.006 }}
          whileTap={{ y: 1, scale: 0.985 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          data-path-node-button-id={node.id}
          onClick={event => onSelect(event.detail === 0)}
          onMouseEnter={() => onCurrentEngagementChange?.(true)}
          onMouseLeave={() => onCurrentEngagementChange?.(false)}
          onFocus={() => {
            setIsNodeFocused(true);
            onCurrentEngagementChange?.(true);
          }}
          onBlur={() => {
            setIsNodeFocused(false);
            onCurrentEngagementChange?.(false);
          }}
          aria-label={`${node.eyebrow}: ${node.title}`}
          aria-disabled={muted || undefined}
          disabled={muted}
          style={{
            width: 104,
            height: 72,
            marginLeft: horizontalNudge,
            border: 'none',
            borderRadius: 36,
            cursor: muted ? 'not-allowed' : 'pointer',
            background: 'transparent',
            color: '#fff',
            boxShadow: 'none',
            display: 'block',
            position: 'relative',
            outline: isNodeFocused ? `3px solid ${node.accent}66` : 'none',
            outlineOffset: 4,
            padding: 0,
          }}
        >
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: 8,
              right: 8,
              bottom: 3,
              height: 33,
              borderRadius: '50%',
              background: ledgeBackground,
              boxShadow: `${glow}, inset 0 -9px 14px rgba(11,24,58,.24)`,
            }}
          />
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: 0,
              height: 52,
              borderRadius: '50%',
              background: topBackground,
              boxShadow: 'inset 0 3px 2px rgba(255,255,255,.45), inset 0 -10px 18px rgba(21,38,86,.14)',
              border: isCurrent ? '1px solid rgba(255,255,255,.86)' : '1px solid rgba(255,255,255,.18)',
            }}
          />
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: 22,
              right: 22,
              top: 8,
              height: 11,
              borderRadius: '50%',
              background: muted ? 'rgba(255,255,255,.08)' : 'rgba(255,255,255,.42)',
              filter: 'blur(.2px)',
            }}
          />

          {isCurrent && (
            <>
              <motion.span
                aria-hidden="true"
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 0.28, scale: 1 }}
                transition={{ duration: 0.24, ease: 'easeOut' }}
                style={{
                  position: 'absolute',
                  inset: -6,
                  borderRadius: '50%',
                  border: `2px solid ${node.accent}44`,
                }}
              />
              <span
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  right: 10,
                  top: 5,
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  background: '#FFFFFF',
                  boxShadow: `0 0 18px ${node.accent}`,
                  opacity: .82,
                }}
              />
            </>
          )}

          {(selected || highlighted) && (
            <motion.span
              aria-hidden="true"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: highlighted ? [0.18, 0.42, 0.18] : 0.36, scale: highlighted ? [1, 1.08, 1] : 1 }}
              transition={{ duration: highlighted ? 0.72 : 0.18, ease: 'easeOut' }}
              style={{
                position: 'absolute',
                inset: -10,
                borderRadius: '50%',
                border: `2px solid ${node.accent}66`,
                boxShadow: `0 0 0 5px ${node.accent}10`,
                pointerEvents: 'none',
              }}
            />
          )}

          <span
            style={{
              position: 'absolute',
              inset: '4px 0 18px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 1,
            }}
          >
            {isDone ? (
              <Check size={30} color="#fff" strokeWidth={3.4} />
            ) : node.kind === 'game' ? (
              <Gamepad2 size={26} color={muted ? '#778091' : isCurrent ? node.accent : '#fff'} strokeWidth={2.6} />
            ) : node.kind === 'simulator' ? (
              <FlaskConical size={25} color={muted ? '#778091' : isCurrent ? node.accent : '#fff'} strokeWidth={2.6} />
            ) : isCurrent ? (
              <Play size={23} fill={node.accent} color={node.accent} style={{ marginLeft: 3 }} />
            ) : (
              <span style={{ fontFamily: 'var(--atl-font-display)', fontSize: 22, fontWeight: 900, color: '#CBD5E1' }}>
                {nodeNumber}
              </span>
            )}
          </span>
        </motion.button>

        <motion.div
          initial={false}
          animate={isCurrent ? { y: -1, rotate: 0 } : { y: 0, rotate: 0 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 2,
            right: index % 2 === 0 ? 4 : 12,
            width: 24,
            height: 24,
            borderRadius: '50%',
            background: isDone ? '#FDE68A' : isCurrent ? '#FFFFFF' : '#E5E7EB',
            color: isDone ? '#B45309' : isCurrent ? node.accent : '#8B93A3',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: 'var(--atl-font-display)',
            fontSize: 12,
            fontWeight: 900,
            boxShadow: isCurrent ? `0 8px 18px ${node.accent}2E` : '0 5px 12px rgba(28,27,42,.11)',
            border: '2px solid #fff',
            zIndex: 2,
          }}
        >
          {nodeBadge}
        </motion.div>

        {index < total - 1 && <div aria-hidden="true" style={{ minHeight: isMobile ? 62 : 68 }} />}
      </div>

      <motion.button
        whileHover={{ x: 1 }}
        transition={{ duration: 0.14, ease: 'easeOut' }}
        onClick={event => onSelect(event.detail === 0)}
        onMouseEnter={() => onCurrentEngagementChange?.(true)}
        onMouseLeave={() => onCurrentEngagementChange?.(false)}
        onFocus={() => {
          setIsLabelFocused(true);
          onCurrentEngagementChange?.(true);
        }}
        onBlur={() => {
          setIsLabelFocused(false);
          onCurrentEngagementChange?.(false);
        }}
        aria-disabled={muted || undefined}
        disabled={muted}
        style={{
          alignSelf: 'center',
          width: '100%',
          textAlign: 'left',
          border: 'none',
          borderRadius: 16,
          background: selected ? `${node.accent}10` : 'transparent',
          boxShadow: 'none',
          padding: '10px 0 12px',
          cursor: muted ? 'not-allowed' : 'pointer',
          minHeight: 48,
          outline: isLabelFocused ? `3px solid ${node.accent}55` : 'none',
          outlineOffset: 3,
        }}
      >
        <div
          style={{
            fontFamily: 'var(--atl-font-body)',
            fontSize: 9,
            fontWeight: 800,
            letterSpacing: '.08em',
            textTransform: 'uppercase',
            color: muted ? '#A7A3AD' : isDone ? completedGlow : node.accent,
            marginBottom: 3,
          }}
        >
          {node.eyebrow}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span
            style={{
              flex: 1,
              minWidth: 0,
              fontFamily: 'var(--atl-font-body)',
              fontSize: 14,
              fontWeight: isCurrent ? 800 : 750,
              color: muted ? '#9DA3AF' : 'var(--atl-ink)',
              letterSpacing: 0,
              lineHeight: 1.35,
              textShadow: isCurrent ? `0 8px 24px ${node.accent}20` : 'none',
            }}
          >
            {node.kind === 'lesson' ? `Lesson ${node.lessonIdx + 1}: ${node.title}` : node.title}
          </span>
        </div>
      </motion.button>
    </div>
  );
}

function MiniStat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        background: 'var(--atl-canvas)',
        border: '1.5px solid var(--atl-hairline)',
        borderRadius: 14,
        padding: '10px 11px',
      }}
    >
      <div style={{ color: '#2E5BFF', display: 'flex', flexShrink: 0 }}>{icon}</div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontFamily: 'var(--atl-font-body)', fontSize: 10, fontWeight: 800, color: 'var(--atl-ink-faint)', textTransform: 'uppercase' }}>
          {label}
        </div>
        <div style={{ fontFamily: 'var(--atl-font-display)', fontSize: 14, fontWeight: 800, color: 'var(--atl-ink)', marginTop: 1 }}>
          {value}
        </div>
      </div>
    </div>
  );
}
