import { Lightbulb, WandSparkles } from "lucide-react";
import type { RequestBuilderBlock, RequestBuilderSlot, RequestBuilderStep } from "../../data/courseData";

interface HintControllerProps {
  step: RequestBuilderStep;
  nextHint?: { block: RequestBuilderBlock; slot: RequestBuilderSlot };
  hintLevel: number;
  onHint: () => void;
}

const SLOT_NAME: Record<RequestBuilderSlot, string> = {
  method: "METHOD",
  endpoint: "ENDPOINT",
  headers: "HEADERS",
  body: "BODY",
};

export function HintController({ step, nextHint, hintLevel, onHint }: HintControllerProps) {
  const hintText = !nextHint
    ? "This request already has the required pieces. Send it to the server."
    : hintLevel <= 0
    ? `Highlight ${nextHint.block.label} and the ${SLOT_NAME[nextHint.slot]} slot.`
    : hintLevel === 1
    ? explain(nextHint.block, nextHint.slot)
    : `Show me will place ${nextHint.block.label} into ${SLOT_NAME[nextHint.slot]}, then you continue.`;

  const label = hintLevel <= 0 ? "Highlight" : hintLevel === 1 ? "Explain" : "Show me";

  return (
    <div
      style={{
        borderRadius: 18,
        border: "1.5px solid #E6E1D8",
        background: "#FFFDF8",
        padding: 14,
        display: "grid",
        gap: 11,
      }}
    >
      <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
        <div
          aria-hidden="true"
          style={{
            width: 34,
            height: 34,
            borderRadius: 12,
            background: "#FEF3C7",
            color: "#D97706",
            display: "grid",
            placeItems: "center",
            flexShrink: 0,
          }}
        >
          <Lightbulb size={17} strokeWidth={2.5} />
        </div>
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              fontFamily: "var(--atl-font-body)",
              fontSize: 11,
              fontWeight: 900,
              color: "#B45309",
              textTransform: "uppercase",
              letterSpacing: ".08em",
            }}
          >
            Hint support
          </div>
          <p
            style={{
              margin: "3px 0 0",
              fontFamily: "var(--atl-font-body)",
              fontSize: 13,
              fontWeight: 650,
              color: "#6B4E16",
              lineHeight: 1.42,
            }}
          >
            {hintText}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onHint}
        style={{
          minHeight: 42,
          border: "none",
          borderRadius: 13,
          background: step.mode === "challenge" ? "linear-gradient(135deg,#1C1B2A,#37344C)" : "#1C1B2A",
          color: "#FFFFFF",
          cursor: "pointer",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          fontFamily: "var(--atl-font-body)",
          fontSize: 13,
          fontWeight: 850,
          boxShadow: "0 4px 0 rgba(0,0,0,.42), 0 10px 22px rgba(28,27,42,.18)",
        }}
      >
        <WandSparkles size={15} strokeWidth={2.4} />
        {label}
      </button>
    </div>
  );
}

function explain(block: RequestBuilderBlock, slot: RequestBuilderSlot) {
  if (block.kind === "method") return `${block.label} belongs in METHOD because it tells the server what action to take.`;
  if (block.kind === "endpoint") return `${block.label} belongs in ENDPOINT because it names the resource path.`;
  if (block.kind === "header") return `${block.label} belongs in HEADERS because it sends metadata about the request.`;
  if (slot === "body") return `${block.label} belongs in BODY because it is the JSON data sent with the request.`;
  return "Place the block where it describes that part of the request.";
}

