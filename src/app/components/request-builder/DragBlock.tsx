import { motion } from "motion/react";
import type { PointerEvent as ReactPointerEvent } from "react";
import type { RequestBuilderBlock } from "../../data/courseData";

interface DragBlockProps {
  block: RequestBuilderBlock;
  selected: boolean;
  highlighted: boolean;
  muted?: boolean;
  shaking?: boolean;
  onSelect: (blockId: string) => void;
  onPointerStart: (event: ReactPointerEvent<HTMLButtonElement>, blockId: string) => void;
}

const KIND_STYLE: Record<RequestBuilderBlock["kind"], { bg: string; border: string; text: string; chip: string }> = {
  method: { bg: "#EEF2FF", border: "#A5B4FC", text: "#1D4ED8", chip: "METHOD" },
  endpoint: { bg: "#FFF7ED", border: "#FDBA74", text: "#B45309", chip: "URL" },
  header: { bg: "#ECFDF5", border: "#86EFAC", text: "#047857", chip: "HEADER" },
  body: { bg: "#FDF2F8", border: "#F9A8D4", text: "#BE185D", chip: "JSON" },
};

export function DragBlock({
  block,
  selected,
  highlighted,
  muted = false,
  shaking = false,
  onSelect,
  onPointerStart,
}: DragBlockProps) {
  const style = KIND_STYLE[block.kind];

  return (
    <motion.button
      type="button"
      data-request-builder-block={block.id}
      aria-pressed={selected}
      aria-label={`${block.label}. ${block.helper ?? ""}`}
      onClick={() => onSelect(block.id)}
      onPointerDown={event => {
        if (event.button !== 0) return;
        onPointerStart(event, block.id);
      }}
      onKeyDown={event => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        onSelect(block.id);
      }}
      animate={{
        x: shaking ? [0, -5, 5, -3, 3, 0] : 0,
        opacity: muted ? 0.42 : 1,
        scale: highlighted ? [1, 1.035, 1] : 1,
      }}
      transition={{
        x: { duration: 0.28, ease: "easeOut" },
        scale: { duration: 0.5, ease: "easeInOut", repeat: highlighted ? Infinity : 0, repeatDelay: 0.35 },
        opacity: { duration: 0.16 },
      }}
      style={{
        minHeight: 50,
        width: "100%",
        border: `1.5px solid ${selected ? style.text : highlighted ? style.text : style.border}`,
        borderRadius: 14,
        background: selected ? "#FFFFFF" : style.bg,
        boxShadow: highlighted
          ? `0 0 0 4px ${style.border}55, 0 9px 18px rgba(28,27,42,.08)`
          : selected
          ? `0 0 0 3px ${style.border}60, 0 8px 18px rgba(28,27,42,.08)`
          : "0 2px 0 rgba(28,27,42,.08), 0 7px 15px rgba(28,27,42,.05)",
        color: style.text,
        cursor: muted ? "default" : "grab",
        padding: "9px 11px",
        display: "grid",
        gridTemplateColumns: "auto minmax(0,1fr)",
        alignItems: "center",
        gap: 8,
        textAlign: "left",
        touchAction: "none",
        userSelect: "none",
        WebkitTapHighlightColor: "transparent",
      }}
    >
      <span
        aria-hidden="true"
        style={{
          borderRadius: 999,
          background: "#FFFFFF",
          border: `1px solid ${style.border}`,
          padding: "3px 6px",
          fontFamily: "var(--atl-font-body)",
          fontSize: 9,
          fontWeight: 900,
          letterSpacing: ".05em",
          lineHeight: 1,
        }}
      >
        {style.chip}
      </span>
      <span
        style={{
          minWidth: 0,
          fontFamily: block.kind === "body" || block.kind === "header" || block.kind === "endpoint" ? "monospace" : "var(--atl-font-body)",
          fontSize: block.kind === "header" ? 12 : 13,
          fontWeight: 850,
          lineHeight: 1.25,
          overflowWrap: "anywhere",
        }}
      >
        {block.label}
      </span>
    </motion.button>
  );
}
