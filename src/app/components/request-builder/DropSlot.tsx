import { motion, AnimatePresence } from "motion/react";
import { X } from "lucide-react";
import type { RequestBuilderBlock, RequestBuilderSlot } from "../../data/courseData";

interface DropSlotProps {
  slot: RequestBuilderSlot;
  title: string;
  hint: string;
  blocks: RequestBuilderBlock[];
  selectedBlock?: RequestBuilderBlock;
  highlighted: boolean;
  active: boolean;
  validHover: boolean;
  invalidHover: boolean;
  invalidPulse: boolean;
  onDropSelected: (slot: RequestBuilderSlot) => void;
  onRemove: (blockId: string) => void;
}

const SLOT_COLOR: Record<RequestBuilderSlot, { accent: string; bg: string; border: string }> = {
  method: { accent: "#1D4ED8", bg: "#EEF2FF", border: "#BFDBFE" },
  endpoint: { accent: "#B45309", bg: "#FFF7ED", border: "#FED7AA" },
  headers: { accent: "#047857", bg: "#ECFDF5", border: "#A7F3D0" },
  body: { accent: "#BE185D", bg: "#FDF2F8", border: "#FBCFE8" },
};

export function DropSlot({
  slot,
  title,
  hint,
  blocks,
  selectedBlock,
  highlighted,
  active,
  validHover,
  invalidHover,
  invalidPulse,
  onDropSelected,
  onRemove,
}: DropSlotProps) {
  const colors = SLOT_COLOR[slot];
  const occupied = blocks.length > 0;
  const borderColor = invalidHover || invalidPulse
    ? "#FDBA74"
    : validHover || highlighted
    ? colors.accent
    : occupied
    ? colors.border
    : "#E6E1D8";

  return (
    <motion.div
      data-request-builder-drop-slot={slot}
      role="button"
      tabIndex={0}
      aria-label={`${title} drop zone${selectedBlock ? `. Press Enter to place ${selectedBlock.label}` : ""}`}
      onClick={() => onDropSelected(slot)}
      onKeyDown={event => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        onDropSelected(slot);
      }}
      animate={{
        x: invalidPulse ? [0, -5, 5, -3, 3, 0] : 0,
        scale: highlighted ? [1, 1.015, 1] : 1,
      }}
      transition={{
        x: { duration: 0.28, ease: "easeOut" },
        scale: { duration: 0.52, repeat: highlighted ? Infinity : 0, repeatDelay: 0.45, ease: "easeInOut" },
      }}
      style={{
        minHeight: slot === "headers" || slot === "body" ? 118 : 86,
        borderRadius: 18,
        border: `2px ${active || highlighted ? "solid" : "dashed"} ${borderColor}`,
        background: invalidHover || invalidPulse
          ? "#FFF7ED"
          : validHover || highlighted
          ? colors.bg
          : occupied
          ? "#FFFFFF"
          : "rgba(255,255,255,.62)",
        boxShadow: highlighted || validHover ? `0 0 0 4px ${colors.border}88, 0 12px 26px rgba(28,27,42,.08)` : "none",
        padding: 12,
        display: "flex",
        flexDirection: "column",
        gap: 9,
        cursor: selectedBlock ? "copy" : "default",
        outline: "none",
        transition: "background .16s, border-color .16s, box-shadow .16s",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <div>
          <div
            style={{
              fontFamily: "var(--atl-font-body)",
              fontSize: 10,
              fontWeight: 900,
              color: colors.accent,
              textTransform: "uppercase",
              letterSpacing: ".08em",
            }}
          >
            {title}
          </div>
          <div
            style={{
              fontFamily: "var(--atl-font-body)",
              fontSize: 11,
              fontWeight: 700,
              color: "#9A958F",
              marginTop: 2,
            }}
          >
            {hint}
          </div>
        </div>
        {occupied && (
          <span
            style={{
              borderRadius: 999,
              background: colors.bg,
              color: colors.accent,
              padding: "3px 8px",
              fontFamily: "var(--atl-font-body)",
              fontSize: 10,
              fontWeight: 900,
            }}
          >
            {blocks.length}
          </span>
        )}
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 7, alignItems: "flex-start", minHeight: 34 }}>
        <AnimatePresence initial={false}>
          {blocks.map(block => (
            <motion.div
              key={block.id}
              layout
              initial={{ opacity: 0, y: 8, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.94 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                maxWidth: "100%",
                borderRadius: 999,
                background: "#FFFFFF",
                border: `1.5px solid ${colors.border}`,
                boxShadow: "0 5px 12px rgba(28,27,42,.07)",
                padding: "7px 7px 7px 10px",
                color: colors.accent,
              }}
            >
              <span
                style={{
                  minWidth: 0,
                  fontFamily: block.kind === "method" ? "var(--atl-font-body)" : "monospace",
                  fontSize: 12,
                  fontWeight: 850,
                  lineHeight: 1.2,
                  overflowWrap: "anywhere",
                }}
              >
                {block.label}
              </span>
              <button
                type="button"
                aria-label={`Remove ${block.label}`}
                onClick={event => {
                  event.stopPropagation();
                  onRemove(block.id);
                }}
                style={{
                  width: 20,
                  height: 20,
                  border: "none",
                  borderRadius: "50%",
                  background: colors.bg,
                  color: colors.accent,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <X size={12} strokeWidth={2.8} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>

        {!occupied && (
          <div
            aria-hidden="true"
            style={{
              width: "100%",
              minHeight: 34,
              borderRadius: 12,
              background: "rgba(236,232,225,.42)",
              display: "grid",
              placeItems: "center",
              fontFamily: "var(--atl-font-body)",
              fontSize: 12,
              fontWeight: 750,
              color: "#B4ACA2",
            }}
          >
            Drop here
          </div>
        )}
      </div>
    </motion.div>
  );
}

