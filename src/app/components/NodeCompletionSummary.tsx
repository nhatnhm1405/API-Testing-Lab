import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { ArrowRight, CheckCircle2, Star, X, Zap } from "lucide-react";
import type { PendingNodeCompletion } from "../types/lessonSession";

interface NodeCompletionSummaryProps {
  result: PendingNodeCompletion;
  onContinue: () => void;
  onClose: () => void;
}

export function NodeCompletionSummary({ result, onContinue, onClose }: NodeCompletionSummaryProps) {
  const [displayXP, setDisplayXP] = useState(0);
  const score = Math.round(result.score);

  useEffect(() => {
    if (result.xpEarned <= 0) {
      setDisplayXP(0);
      return;
    }

    let frame = 0;
    const frames = 24;
    const timer = window.setInterval(() => {
      frame += 1;
      setDisplayXP(Math.min(result.xpEarned, Math.round((frame / frames) * result.xpEarned)));
      if (frame >= frames) window.clearInterval(timer);
    }, 22);

    return () => window.clearInterval(timer);
  }, [result.xpEarned]);

  return (
    <motion.div
      data-node-completion-summary
      role="dialog"
      aria-modal="false"
      aria-labelledby="node-completion-summary-title"
      initial={{ opacity: 0, y: 14, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 12, scale: 0.985 }}
      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      style={{
        width: "100%",
        borderRadius: 18,
        border: "1px solid rgba(255,255,255,.12)",
        background: "linear-gradient(180deg,#252A33 0%,#171B22 100%)",
        boxShadow: "0 18px 42px rgba(28,27,42,.28), inset 0 1px 0 rgba(255,255,255,.06)",
        padding: 16,
        color: "#F8FAFC",
        pointerEvents: "auto",
      }}
    >
      <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
        <div
          aria-hidden="true"
          style={{
            width: 42,
            height: 42,
            borderRadius: "50%",
            background: "linear-gradient(135deg,#2BD46B,#8FE34A)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 9px 24px rgba(43,212,107,.24)",
            flexShrink: 0,
          }}
        >
          <CheckCircle2 size={23} color="#FFFFFF" strokeWidth={2.8} />
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            id="node-completion-summary-title"
            style={{
              fontFamily: "var(--atl-font-display)",
              fontSize: 18,
              fontWeight: 850,
              lineHeight: 1.18,
              marginBottom: 3,
            }}
          >
            Lesson complete!
          </div>
          <div
            style={{
              fontFamily: "var(--atl-font-body)",
              fontSize: 13,
              fontWeight: 750,
              color: "#CBD5E1",
              lineHeight: 1.3,
              overflowWrap: "anywhere",
            }}
          >
            {result.nodeTitle}
          </div>
        </div>

        <button
          type="button"
          aria-label="Dismiss completion summary"
          onClick={onClose}
          style={{
            width: 30,
            height: 30,
            border: "none",
            borderRadius: "50%",
            background: "rgba(255,255,255,.08)",
            color: "#CBD5E1",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <X size={16} strokeWidth={2.5} />
        </button>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, minmax(0,1fr))",
          gap: 8,
          marginTop: 14,
        }}
      >
        <SummaryMetric
          icon={<CheckCircle2 size={15} color="#2BD46B" />}
          label="Correct"
          value={`${result.correctAnswers}/${result.totalQuestions}`}
        />
        <SummaryMetric
          icon={<Star size={15} color="#F59E0B" fill="#F59E0B" />}
          label="Score"
          value={`${score}%`}
        />
        <SummaryMetric
          icon={<Zap size={15} color="#B9E534" fill="#B9E534" strokeWidth={0} />}
          label="XP"
          value={`+${displayXP}`}
        />
      </div>

      <button
        type="button"
        onClick={onContinue}
        style={{
          width: "100%",
          minHeight: 46,
          marginTop: 14,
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
        Continue
        <ArrowRight size={17} strokeWidth={2.7} />
      </button>
    </motion.div>
  );
}

function SummaryMetric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div
      style={{
        minWidth: 0,
        borderRadius: 12,
        background: "rgba(255,255,255,.07)",
        border: "1px solid rgba(255,255,255,.08)",
        padding: "10px 8px",
        textAlign: "center",
      }}
    >
      <div style={{ display: "flex", justifyContent: "center", marginBottom: 4 }}>{icon}</div>
      <div
        style={{
          fontFamily: "var(--atl-font-display)",
          fontSize: 17,
          fontWeight: 850,
          color: "#FFFFFF",
          lineHeight: 1,
        }}
      >
        {value}
      </div>
      <div
        style={{
          marginTop: 4,
          fontFamily: "var(--atl-font-body)",
          fontSize: 10,
          fontWeight: 800,
          color: "#A7B0C0",
          textTransform: "uppercase",
          letterSpacing: ".06em",
          lineHeight: 1,
        }}
      >
        {label}
      </div>
    </div>
  );
}
