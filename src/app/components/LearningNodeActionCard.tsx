import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight } from "lucide-react";

export type LearningActionNode = {
  id: string;
  title: string;
  eyebrow: string;
  accent: string;
  kind: "game" | "lesson" | "simulator";
  lessonIdx?: number;
};

interface LearningNodeActionCardProps {
  node: LearningActionNode;
  isCurrent: boolean;
  focusRequest: number;
  onStart: () => void;
  onJumpHere: () => void;
}

export function LearningNodeActionCard({
  node,
  isCurrent,
  focusRequest,
  onStart,
  onJumpHere,
}: LearningNodeActionCardProps) {
  const actionRef = useRef<HTMLButtonElement | null>(null);
  const actionLabel = isCurrent ? "Start" : "Jump here";
  const displayTitle = node.kind === "lesson" && typeof node.lessonIdx === "number"
    ? `Lesson ${node.lessonIdx + 1}: ${node.title}`
    : node.title;

  useEffect(() => {
    if (focusRequest <= 0) return;
    actionRef.current?.focus({ preventScroll: true });
  }, [focusRequest]);

  return (
    <motion.div
      data-learning-node-action-card
      role="region"
      aria-label="Learning path action"
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 10, scale: 0.98 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      style={{
        width: "100%",
        borderRadius: 18,
        border: "1px solid rgba(255,255,255,.12)",
        background: "linear-gradient(180deg,#252A33 0%,#171B22 100%)",
        boxShadow: "0 18px 42px rgba(28,27,42,.26), inset 0 1px 0 rgba(255,255,255,.06)",
        padding: 14,
        pointerEvents: "auto",
      }}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={node.id}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.16, ease: "easeOut" }}
          style={{ marginBottom: 12 }}
        >
          <div
            style={{
              fontFamily: "var(--atl-font-body)",
              fontSize: 10,
              fontWeight: 900,
              letterSpacing: ".08em",
              textTransform: "uppercase",
              color: node.accent,
              marginBottom: 4,
            }}
          >
            {node.eyebrow}
          </div>
          <div
            style={{
              fontFamily: "var(--atl-font-display)",
              fontSize: 17,
              fontWeight: 850,
              lineHeight: 1.2,
              color: "#F8FAFC",
              letterSpacing: 0,
              overflowWrap: "anywhere",
            }}
          >
            {displayTitle}
          </div>
        </motion.div>
      </AnimatePresence>

      <motion.button
        ref={actionRef}
        type="button"
        onClick={isCurrent ? onStart : onJumpHere}
        whileHover={{ y: -1 }}
        whileTap={{ scale: 0.98 }}
        transition={{ duration: 0.1, ease: "easeOut" }}
        aria-label={`${actionLabel}: ${displayTitle}`}
        style={{
          width: "100%",
          minHeight: 46,
          border: "none",
          borderRadius: 14,
          cursor: "pointer",
          background: "linear-gradient(135deg,var(--atl-blue-start),var(--atl-blue-end))",
          color: "#FFFFFF",
          boxShadow: "0 4px 0 var(--atl-blue-ledge), 0 10px 24px rgba(46,91,255,.32)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          fontFamily: "var(--atl-font-body)",
          fontSize: 15,
          fontWeight: 850,
          letterSpacing: 0,
        }}
      >
        {actionLabel}
        {isCurrent && <ArrowRight size={17} strokeWidth={2.7} />}
      </motion.button>
    </motion.div>
  );
}
