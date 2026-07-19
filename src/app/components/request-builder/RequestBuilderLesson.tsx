import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, CheckCircle2, RotateCcw, Send } from "lucide-react";
import type { RequestBuilderBlock, RequestBuilderData, RequestBuilderSlot, RequestBuilderStep } from "../../data/courseData";
import { playSound } from "../../lib/sound";
import { useIsMobile } from "../ui/use-mobile";
import { DragBlock } from "./DragBlock";
import { DropSlot } from "./DropSlot";
import { HintController } from "./HintController";
import { LiveRequestPreview } from "./LiveRequestPreview";
import { SimulatedServerPanel } from "./SimulatedServerPanel";
import { VisualDatabase } from "./VisualDatabase";
import type { DatabaseState, DragState, ServerResponse, WorkbenchState } from "./types";
import { EMPTY_WORKBENCH } from "./types";
import type { LessonNodeProgress, NodeCompletionResult } from "../../types/lessonSession";

interface RequestBuilderLessonProps {
  data: RequestBuilderData;
  nodeId: string;
  moduleId: string;
  xp: number;
  accent: string;
  onProgressChange: (progress: LessonNodeProgress) => void;
  onComplete: (result: NodeCompletionResult) => void;
}

type RequiredTarget = {
  blockId: string;
  slot: RequestBuilderSlot;
};

const SLOT_LABEL: Record<RequestBuilderSlot, string> = {
  method: "METHOD",
  endpoint: "ENDPOINT",
  headers: "HEADERS",
  body: "BODY",
};

const SLOT_HINT: Record<RequestBuilderSlot, string> = {
  method: "What action should the server take?",
  endpoint: "Which resource path should receive it?",
  headers: "Metadata the server reads before the body.",
  body: "JSON data sent with POST requests.",
};

const INITIAL_DATABASE: DatabaseState = {
  users: [
    { id: 1, name: "Ada" },
    { id: 2, name: "Linh" },
  ],
  products: [
    { id: 7, name: "Notebook" },
  ],
};

export function RequestBuilderLesson({
  data,
  nodeId,
  moduleId,
  xp,
  accent,
  onProgressChange,
  onComplete,
}: RequestBuilderLessonProps) {
  const isMobile = useIsMobile();
  const [stepIndex, setStepIndex] = useState(0);
  const [workbench, setWorkbench] = useState<WorkbenchState>(EMPTY_WORKBENCH);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const [hoverSlot, setHoverSlot] = useState<RequestBuilderSlot | null>(null);
  const [invalidSlot, setInvalidSlot] = useState<RequestBuilderSlot | null>(null);
  const [shakeBlockId, setShakeBlockId] = useState<string | null>(null);
  const [dropNotice, setDropNotice] = useState<string | null>(null);
  const [hintLevel, setHintLevel] = useState(0);
  const [hintFocus, setHintFocus] = useState<RequiredTarget | null>(null);
  const [sending, setSending] = useState(false);
  const [response, setResponse] = useState<ServerResponse | null>(null);
  const [successForStep, setSuccessForStep] = useState(false);
  const [database, setDatabase] = useState<DatabaseState>(INITIAL_DATABASE);
  const sendTimeoutRef = useRef<number | null>(null);
  const completionTimeoutRef = useRef<number | null>(null);

  const step = data.steps[Math.min(stepIndex, data.steps.length - 1)];
  const blockById = useMemo(() => new Map(data.blocks.map(block => [block.id, block])), [data.blocks]);
  const getBlock = useCallback((id: string | null) => (id ? blockById.get(id) : undefined), [blockById]);
  const selectedBlock = getBlock(selectedBlockId);
  const requiredTargets = useMemo(() => getRequiredTargets(step), [step]);
  const nextHint = requiredTargets.find(target => !isTargetPlaced(workbench, target));
  const nextHintBlock = nextHint ? getBlock(nextHint.blockId) : undefined;

  const completedStepCount = Math.min(stepIndex + (successForStep ? 1 : 0), data.steps.length);
  useEffect(() => {
    onProgressChange({
      completedStepCount,
      totalStepCount: data.steps.length,
      label: `Step ${Math.min(stepIndex + 1, data.steps.length)} of ${data.steps.length}`,
    });
  }, [completedStepCount, data.steps.length, onProgressChange, stepIndex]);

  useEffect(() => {
    setWorkbench(EMPTY_WORKBENCH);
    setSelectedBlockId(null);
    setDrag(null);
    dragRef.current = null;
    setHoverSlot(null);
    setInvalidSlot(null);
    setShakeBlockId(null);
    setDropNotice(null);
    setHintLevel(0);
    setHintFocus(null);
    setSending(false);
    setResponse(null);
    setSuccessForStep(false);
    setDatabase(current => clearFreshFlags(current));
  }, [step.id]);

  useEffect(() => () => {
    if (sendTimeoutRef.current !== null) {
      window.clearTimeout(sendTimeoutRef.current);
    }
    if (completionTimeoutRef.current !== null) {
      window.clearTimeout(completionTimeoutRef.current);
    }
  }, []);

  useEffect(() => {
    if (!drag) return undefined;

    const handlePointerMove = (event: PointerEvent) => {
      event.preventDefault();
      const current = dragRef.current;
      if (!current) return;
      const next = { ...current, x: event.clientX, y: event.clientY };
      dragRef.current = next;
      setDrag(next);
      setHoverSlot(readSlotFromPoint(event.clientX, event.clientY));
    };

    const handlePointerUp = (event: PointerEvent) => {
      const current = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      setHoverSlot(null);
      if (!current) return;

      const block = getBlock(current.blockId);
      const slot = readSlotFromPoint(event.clientX, event.clientY);
      if (!block || !slot) return;
      placeBlock(slot, block);
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: false });
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [drag?.blockId, getBlock]);

  const availableBlocks = step.availableBlockIds.map(id => getBlock(id)).filter(Boolean) as RequestBuilderBlock[];

  const beginDrag = (event: ReactPointerEvent<HTMLButtonElement>, blockId: string) => {
    const block = getBlock(blockId);
    if (!block) return;
    playSound("select");
    setSelectedBlockId(blockId);
    setDropNotice(null);
    const nextDrag = { blockId, x: event.clientX, y: event.clientY };
    dragRef.current = nextDrag;
    setDrag(nextDrag);
  };

  const selectBlock = (blockId: string) => {
    const block = getBlock(blockId);
    if (!block) return;
    playSound("select");
    setSelectedBlockId(blockId);
    setDropNotice(block.helper ?? null);
  };

  const placeBlock = useCallback((slot: RequestBuilderSlot, block: RequestBuilderBlock) => {
    const validation = validateSlot(slot, block, workbench);
    if (!validation.ok) {
      showInvalid(block.id, slot, validation.message);
      return false;
    }

    setWorkbench(current => applyBlockToWorkbench(current, slot, block.id));
    setResponse(null);
    setSuccessForStep(false);
    setDropNotice(`${block.label} placed in ${SLOT_LABEL[slot]}.`);
    setSelectedBlockId(null);
    setHintFocus(null);
    playSound("pop");
    return true;
  }, [workbench]);

  const showInvalid = (blockId: string, slot: RequestBuilderSlot, message: string) => {
    setInvalidSlot(slot);
    setShakeBlockId(blockId);
    setDropNotice(message);
    playSound("wrong");
    window.setTimeout(() => setInvalidSlot(current => current === slot ? null : current), 360);
    window.setTimeout(() => setShakeBlockId(current => current === blockId ? null : current), 360);
  };

  const removeBlock = (blockId: string) => {
    setWorkbench(current => removeBlockFromWorkbench(current, blockId));
    setResponse(null);
    setSuccessForStep(false);
    setDropNotice("Block removed. You can place it again.");
    playSound("select");
  };

  const handleHint = () => {
    if (!nextHint || !nextHintBlock) {
      setDropNotice("This request has the required pieces. Send it to the server.");
      return;
    }

    setHintFocus(nextHint);
    if (hintLevel <= 0) {
      setHintLevel(1);
      setDropNotice(`Look for ${nextHintBlock.label}, then place it in ${SLOT_LABEL[nextHint.slot]}.`);
      playSound("reveal");
      return;
    }

    if (hintLevel === 1) {
      setHintLevel(2);
      setDropNotice(nextHintBlock.helper ?? "This block is one useful part of the request.");
      playSound("reveal");
      return;
    }

    placeBlock(nextHint.slot, nextHintBlock);
    setHintLevel(0);
    setHintFocus(null);
  };

  const handleSend = () => {
    if (sending || !canSend(workbench)) return;
    setSending(true);
    setResponse(null);
    setDropNotice(null);
    setDatabase(current => clearFreshFlags(current));
    playSound("whoosh");

    if (sendTimeoutRef.current !== null) window.clearTimeout(sendTimeoutRef.current);
    sendTimeoutRef.current = window.setTimeout(() => {
      const result = simulateRequest(workbench, getBlock, step);
      sendTimeoutRef.current = null;
      setResponse(result.response);
      setSending(false);
      setDatabase(current => applyResponseToDatabase(current, result.response));

      const stepSolved = step.mode === "explore" ? true : result.matchesStep;
      setSuccessForStep(stepSolved);

      if (stepSolved) {
        playSound(step.mode === "challenge" ? "correct" : "ding");
      } else {
        playSound("wrong");
      }

      if (step.mode === "challenge" && result.matchesStep) {
        completionTimeoutRef.current = window.setTimeout(() => {
          onComplete({
            nodeId,
            moduleId,
            score: 100,
            correctAnswers: 1,
            totalQuestions: 1,
            xpEarned: xp,
            completedAt: Date.now(),
          });
        }, 900);
      }
    }, 760);
  };

  const handleContinue = () => {
    if (!successForStep || step.mode === "challenge") return;
    setStepIndex(current => Math.min(current + 1, data.steps.length - 1));
  };

  const resetWorkbench = () => {
    setWorkbench(EMPTY_WORKBENCH);
    setResponse(null);
    setSuccessForStep(false);
    setSelectedBlockId(null);
    setDropNotice("Workbench cleared.");
    playSound("select");
  };

  const slotBlocks = {
    method: getBlock(workbench.method) ? [getBlock(workbench.method)!] : [],
    endpoint: getBlock(workbench.endpoint) ? [getBlock(workbench.endpoint)!] : [],
    headers: workbench.headers.map(id => getBlock(id)).filter(Boolean) as RequestBuilderBlock[],
    body: getBlock(workbench.body) ? [getBlock(workbench.body)!] : [],
  };

  return (
    <div
      style={{
        display: "grid",
        gap: 16,
        paddingBottom: 84,
      }}
    >
      <section
        style={{
          display: "grid",
          gridTemplateColumns: isMobile ? "1fr" : "minmax(0,1.18fr) minmax(320px,.82fr)",
          gap: 16,
          alignItems: "start",
        }}
      >
        <div style={{ display: "grid", gap: 14 }}>
          <LessonHeader step={step} accent={accent} stepIndex={stepIndex} total={data.steps.length} xp={xp} />

          <div
            style={{
              borderRadius: 22,
              border: "1.5px solid #E6E1D8",
              background: "#FFFFFF",
              boxShadow: "0 16px 42px rgba(28,27,42,.08)",
              padding: isMobile ? 14 : 18,
              display: "grid",
              gap: 16,
            }}
          >
            <div
              style={{
                display: "grid",
                gridTemplateColumns: isMobile ? "1fr" : "minmax(0,1fr) minmax(0,1fr)",
                gap: 12,
              }}
            >
              <DropSlot
                slot="method"
                title="Method"
                hint={SLOT_HINT.method}
                blocks={slotBlocks.method}
                selectedBlock={selectedBlock}
                highlighted={hintFocus?.slot === "method"}
                active={Boolean(drag)}
                validHover={hoverSlot === "method" && selectedBlock?.kind === "method"}
                invalidHover={hoverSlot === "method" && Boolean(selectedBlock) && selectedBlock?.kind !== "method"}
                invalidPulse={invalidSlot === "method"}
                onDropSelected={slot => selectedBlock && placeBlock(slot, selectedBlock)}
                onRemove={removeBlock}
              />
              <DropSlot
                slot="endpoint"
                title="Endpoint"
                hint={SLOT_HINT.endpoint}
                blocks={slotBlocks.endpoint}
                selectedBlock={selectedBlock}
                highlighted={hintFocus?.slot === "endpoint"}
                active={Boolean(drag)}
                validHover={hoverSlot === "endpoint" && selectedBlock?.kind === "endpoint"}
                invalidHover={hoverSlot === "endpoint" && Boolean(selectedBlock) && selectedBlock?.kind !== "endpoint"}
                invalidPulse={invalidSlot === "endpoint"}
                onDropSelected={slot => selectedBlock && placeBlock(slot, selectedBlock)}
                onRemove={removeBlock}
              />
            </div>

            <DropSlot
              slot="headers"
              title="Headers"
              hint={SLOT_HINT.headers}
              blocks={slotBlocks.headers}
              selectedBlock={selectedBlock}
              highlighted={hintFocus?.slot === "headers"}
              active={Boolean(drag)}
              validHover={hoverSlot === "headers" && selectedBlock?.kind === "header"}
              invalidHover={hoverSlot === "headers" && Boolean(selectedBlock) && selectedBlock?.kind !== "header"}
              invalidPulse={invalidSlot === "headers"}
              onDropSelected={slot => selectedBlock && placeBlock(slot, selectedBlock)}
              onRemove={removeBlock}
            />
            <DropSlot
              slot="body"
              title="Body"
              hint={SLOT_HINT.body}
              blocks={slotBlocks.body}
              selectedBlock={selectedBlock}
              highlighted={hintFocus?.slot === "body"}
              active={Boolean(drag)}
              validHover={hoverSlot === "body" && selectedBlock?.kind === "body"}
              invalidHover={hoverSlot === "body" && Boolean(selectedBlock) && selectedBlock?.kind !== "body"}
              invalidPulse={invalidSlot === "body"}
              onDropSelected={slot => selectedBlock && placeBlock(slot, selectedBlock)}
              onRemove={removeBlock}
            />

            <AnimatePresence>
              {dropNotice && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  style={{
                    borderRadius: 13,
                    background: "#F8F7F4",
                    border: "1.5px solid #ECE8E1",
                    padding: "9px 12px",
                    fontFamily: "var(--atl-font-body)",
                    fontSize: 12,
                    fontWeight: 700,
                    color: "#6B6A7B",
                    lineHeight: 1.35,
                  }}
                >
                  {dropNotice}
                </motion.div>
              )}
            </AnimatePresence>

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <SendButton enabled={canSend(workbench) && !sending} sending={sending} onClick={handleSend} />
              <button
                type="button"
                onClick={resetWorkbench}
                style={{
                  minHeight: 48,
                  border: "1.5px solid #E6E1D8",
                  borderRadius: 999,
                  background: "#FFFFFF",
                  color: "#6B6A7B",
                  cursor: "pointer",
                  padding: "0 18px",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  fontFamily: "var(--atl-font-body)",
                  fontSize: 14,
                  fontWeight: 850,
                }}
              >
                <RotateCcw size={15} strokeWidth={2.5} />
                Clear
              </button>
            </div>

            {successForStep && step.mode !== "challenge" && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                style={{
                  borderRadius: 16,
                  border: "1.5px solid #BBF7D0",
                  background: "#ECFDF3",
                  padding: 13,
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <CheckCircle2 size={22} color="#16A34A" strokeWidth={2.7} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontFamily: "var(--atl-font-display)", fontSize: 15, fontWeight: 850, color: "#15803D" }}>
                    Step complete
                  </div>
                  <p style={{ margin: "2px 0 0", fontFamily: "var(--atl-font-body)", fontSize: 12, fontWeight: 700, color: "#166534", lineHeight: 1.35 }}>
                    {step.successExplanation}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleContinue}
                  style={{
                    minHeight: 42,
                    border: "none",
                    borderRadius: 999,
                    background: "linear-gradient(135deg,#2BD46B,#8FE34A)",
                    color: "#FFFFFF",
                    cursor: "pointer",
                    padding: "0 16px",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 7,
                    fontFamily: "var(--atl-font-body)",
                    fontSize: 13,
                    fontWeight: 850,
                    boxShadow: "0 4px 0 #1FA854, 0 8px 18px rgba(43,212,107,.22)",
                  }}
                >
                  Continue
                  <ArrowRight size={15} strokeWidth={2.7} />
                </button>
              </motion.div>
            )}
          </div>
        </div>

        <aside style={{ display: "grid", gap: 14 }}>
          <HintController
            step={step}
            nextHint={nextHint && nextHintBlock ? { block: nextHintBlock, slot: nextHint.slot } : undefined}
            hintLevel={hintLevel}
            onHint={handleHint}
          />
          <LiveRequestPreview workbench={workbench} getBlock={getBlock} />
          <SimulatedServerPanel sending={sending} response={response} />
          <VisualDatabase database={database} highlightKind={response?.highlightKind} />
        </aside>
      </section>

      <div
        style={{
          borderRadius: 22,
          border: "1.5px solid #E6E1D8",
          background: "#FFFFFF",
          padding: isMobile ? 14 : 18,
          boxShadow: "0 14px 32px rgba(28,27,42,.06)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            marginBottom: 12,
          }}
        >
          <div>
            <div
              style={{
                fontFamily: "var(--atl-font-body)",
                fontSize: 11,
                fontWeight: 900,
                color: "#8D8792",
                textTransform: "uppercase",
                letterSpacing: ".08em",
              }}
            >
              Blocks
            </div>
            <p style={{ margin: "3px 0 0", fontFamily: "var(--atl-font-body)", fontSize: 13, fontWeight: 650, color: "#6B6A7B" }}>
              Drag a block into a slot, or select a block and press Enter on a slot.
            </p>
          </div>
          {selectedBlock && (
            <span
              style={{
                borderRadius: 999,
                background: `${accent}18`,
                color: accent,
                padding: "6px 10px",
                fontFamily: "var(--atl-font-body)",
                fontSize: 12,
                fontWeight: 850,
              }}
            >
              Selected: {selectedBlock.label}
            </span>
          )}
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: isMobile ? "1fr" : "repeat(3, minmax(0,1fr))",
            gap: 10,
          }}
        >
          {availableBlocks.map(block => (
            <DragBlock
              key={block.id}
              block={block}
              selected={selectedBlockId === block.id}
              highlighted={hintFocus?.blockId === block.id}
              shaking={shakeBlockId === block.id}
              muted={isBlockPlaced(workbench, block.id)}
              onSelect={selectBlock}
              onPointerStart={beginDrag}
            />
          ))}
        </div>
      </div>

      <AnimatePresence>
        {drag && selectedBlock && (
          <motion.div
            key="request-builder-drag-ghost"
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.92 }}
            style={{
              position: "fixed",
              left: drag.x,
              top: drag.y,
              transform: "translate(-50%, -50%)",
              zIndex: 200,
              pointerEvents: "none",
              width: 230,
              borderRadius: 16,
              border: "1.5px solid #FFFFFF",
              background: "#1C1B2A",
              color: "#FFFFFF",
              boxShadow: "0 18px 42px rgba(28,27,42,.28)",
              padding: "12px 14px",
              fontFamily: selectedBlock.kind === "method" ? "var(--atl-font-body)" : "monospace",
              fontSize: 13,
              fontWeight: 900,
              textAlign: "center",
            }}
          >
            {selectedBlock.label}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function LessonHeader({
  step,
  accent,
  stepIndex,
  total,
  xp,
}: {
  step: RequestBuilderStep;
  accent: string;
  stepIndex: number;
  total: number;
  xp: number;
}) {
  return (
    <div
      style={{
        borderRadius: 22,
        background: "linear-gradient(135deg,#252A33,#171B22)",
        color: "#FFFFFF",
        boxShadow: "0 18px 42px rgba(28,27,42,.2)",
        padding: 18,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 9 }}>
        <span
          style={{
            fontFamily: "var(--atl-font-body)",
            fontSize: 11,
            fontWeight: 900,
            textTransform: "uppercase",
            letterSpacing: ".08em",
            color: accent,
          }}
        >
          Step {stepIndex + 1} / {total}
        </span>
        <span
          style={{
            borderRadius: 999,
            background: "rgba(255,255,255,.08)",
            padding: "5px 9px",
            fontFamily: "var(--atl-font-body)",
            fontSize: 12,
            fontWeight: 850,
            color: "#F8FAFC",
          }}
        >
          {xp} XP
        </span>
      </div>
      <h2
        style={{
          margin: 0,
          fontFamily: "var(--atl-font-display)",
          fontSize: 24,
          fontWeight: 900,
          lineHeight: 1.1,
          letterSpacing: 0,
        }}
      >
        {step.title}
      </h2>
      <p
        style={{
          margin: "8px 0 0",
          fontFamily: "var(--atl-font-body)",
          fontSize: 15,
          fontWeight: 700,
          color: "#CBD5E1",
          lineHeight: 1.42,
        }}
      >
        {step.goal}
      </p>
    </div>
  );
}

function SendButton({ enabled, sending, onClick }: { enabled: boolean; sending: boolean; onClick: () => void }) {
  return (
    <motion.button
      type="button"
      whileHover={enabled ? { y: -1, filter: "brightness(1.04)" } : {}}
      whileTap={enabled ? { y: 3, scale: 0.99 } : {}}
      onClick={enabled ? onClick : undefined}
      disabled={!enabled}
      style={{
        minHeight: 48,
        flex: 1,
        minWidth: 190,
        border: "none",
        borderRadius: 999,
        background: enabled ? "linear-gradient(135deg,#2E5BFF,#EC4899)" : "#EDE9E2",
        color: enabled ? "#FFFFFF" : "#A7A3AD",
        cursor: enabled ? "pointer" : "not-allowed",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        fontFamily: "var(--atl-font-body)",
        fontSize: 15,
        fontWeight: 900,
        boxShadow: enabled ? "0 4px 0 #1E3FCC, 0 12px 24px rgba(46,91,255,.24)" : "none",
      }}
    >
      {sending ? (
        <span style={{ display: "inline-flex", gap: 5 }}>
          {[0, 1, 2].map(i => (
            <motion.span
              key={i}
              animate={{ scale: [1, 1.45, 1] }}
              transition={{ duration: 0.52, repeat: Infinity, delay: i * 0.1 }}
              style={{ width: 7, height: 7, borderRadius: "50%", background: "#FFFFFF" }}
            />
          ))}
        </span>
      ) : (
        <>
          Send
          <Send size={16} strokeWidth={2.6} />
        </>
      )}
    </motion.button>
  );
}

function getRequiredTargets(step: RequestBuilderStep): RequiredTarget[] {
  if (step.guidedTargets?.length) return step.guidedTargets;
  const targets: RequiredTarget[] = [];
  if (step.required.method) targets.push({ blockId: step.required.method, slot: "method" });
  if (step.required.endpoint) targets.push({ blockId: step.required.endpoint, slot: "endpoint" });
  step.required.headers?.forEach(blockId => targets.push({ blockId, slot: "headers" }));
  if (step.required.body) targets.push({ blockId: step.required.body, slot: "body" });
  return targets;
}

function isTargetPlaced(workbench: WorkbenchState, target: RequiredTarget) {
  if (target.slot === "method") return workbench.method === target.blockId;
  if (target.slot === "endpoint") return workbench.endpoint === target.blockId;
  if (target.slot === "headers") return workbench.headers.includes(target.blockId);
  return workbench.body === target.blockId;
}

function isBlockPlaced(workbench: WorkbenchState, blockId: string) {
  return workbench.method === blockId || workbench.endpoint === blockId || workbench.body === blockId || workbench.headers.includes(blockId);
}

function canSend(workbench: WorkbenchState) {
  return Boolean(workbench.method && workbench.endpoint);
}

function validateSlot(slot: RequestBuilderSlot, block: RequestBuilderBlock, workbench: WorkbenchState): { ok: true } | { ok: false; message: string } {
  const expectedKind = slot === "headers" ? "header" : slot;
  if (block.kind !== expectedKind) {
    return { ok: false, message: `${block.label} does not belong in ${SLOT_LABEL[slot]}.` };
  }

  if (slot === "headers" && workbench.headers.includes(block.id)) {
    return { ok: false, message: `${block.label} is already in HEADERS.` };
  }

  return { ok: true };
}

function applyBlockToWorkbench(current: WorkbenchState, slot: RequestBuilderSlot, blockId: string): WorkbenchState {
  const withoutBlock = removeBlockFromWorkbench(current, blockId);
  if (slot === "method") return { ...withoutBlock, method: blockId };
  if (slot === "endpoint") return { ...withoutBlock, endpoint: blockId };
  if (slot === "body") return { ...withoutBlock, body: blockId };
  return { ...withoutBlock, headers: [...withoutBlock.headers, blockId] };
}

function removeBlockFromWorkbench(current: WorkbenchState, blockId: string): WorkbenchState {
  return {
    method: current.method === blockId ? null : current.method,
    endpoint: current.endpoint === blockId ? null : current.endpoint,
    headers: current.headers.filter(id => id !== blockId),
    body: current.body === blockId ? null : current.body,
  };
}

function readSlotFromPoint(x: number, y: number): RequestBuilderSlot | null {
  if (typeof document === "undefined") return null;
  const element = document.elementFromPoint(x, y);
  const slot = element?.closest<HTMLElement>("[data-request-builder-drop-slot]")?.dataset.requestBuilderDropSlot;
  return slot === "method" || slot === "endpoint" || slot === "headers" || slot === "body" ? slot : null;
}

function simulateRequest(
  workbench: WorkbenchState,
  getBlock: (id: string | null) => RequestBuilderBlock | undefined,
  step: RequestBuilderStep
): { response: ServerResponse; matchesStep: boolean } {
  const method = getBlock(workbench.method)?.value;
  const endpoint = getBlock(workbench.endpoint)?.value;
  const bodyId = workbench.body;
  const hasJsonHeader = workbench.headers.includes("header-content-type");
  const matchesStep = requestMatchesStep(workbench, step);

  if (!method || !endpoint) {
    return {
      matchesStep: false,
      response: {
        status: 400,
        statusText: "Bad Request",
        title: "Request is incomplete",
        message: "The server needs at least a method and endpoint before it can route the request.",
        bodyLines: ['{', '  "error": "missing method or endpoint"', '}'],
        tone: "error",
      },
    };
  }

  if (endpoint !== "/users" && endpoint !== "/products") {
    return {
      matchesStep: false,
      response: {
        status: 404,
        statusText: "Not Found",
        title: "That path does not exist",
        message: `${endpoint} is not a route in this tiny API. Check the endpoint block.`,
        bodyLines: ['{', `  "path": "${endpoint}",`, '  "error": "not found"', '}'],
        tone: "error",
        highlightKind: "path",
      },
    };
  }

  if (method === "GET") {
    if (bodyId) {
      return {
        matchesStep: false,
        response: {
          status: 200,
          statusText: "OK",
          title: "GET read data and ignored the body",
          message: "GET is a reading operation. The server returns data, but it does not create a new row from the body.",
          bodyLines: endpoint === "/users" ? userListBody() : productListBody(),
          tone: "warning",
          highlightKind: endpoint === "/users" ? "users" : "products",
        },
      };
    }

    return {
      matchesStep,
      response: {
        status: 200,
        statusText: "OK",
        title: endpoint === "/users" ? "Users returned" : "Products returned",
        message: "GET asks the server to return existing data without changing it.",
        bodyLines: endpoint === "/users" ? userListBody() : productListBody(),
        tone: "success",
        highlightKind: endpoint === "/users" ? "users" : "products",
      },
    };
  }

  if (method === "DELETE") {
    return {
      matchesStep: false,
      response: {
        status: 405,
        statusText: "Method Not Allowed",
        title: "DELETE is not part of this task",
        message: "This lesson is about reading with GET and creating with POST. DELETE would remove data.",
        bodyLines: ['{', '  "error": "use POST for this build challenge"', '}'],
        tone: "warning",
      },
    };
  }

  if (method === "POST") {
    if (!hasJsonHeader) {
      return {
        matchesStep: false,
        response: {
          status: 415,
          statusText: "Unsupported Media Type",
          title: "The server cannot read the JSON yet",
          message: "Add Content-Type: application/json so the server knows how to parse the body.",
          bodyLines: ['{', '  "error": "Content-Type must be application/json"', '}'],
          tone: "error",
          highlightKind: "header",
        },
      };
    }

    if (!bodyId) {
      return {
        matchesStep: false,
        response: {
          status: 400,
          statusText: "Bad Request",
          title: "The body is missing",
          message: "POST creates data, so the server needs a JSON body with the new values.",
          bodyLines: ['{', '  "error": "request body required"', '}'],
          tone: "error",
          highlightKind: "body",
        },
      };
    }

    if (endpoint === "/users" && bodyId !== "body-user-minh") {
      return wrongBodyShape("users", "name");
    }

    if (endpoint === "/products" && bodyId !== "body-product-12") {
      return wrongBodyShape("products", "productId");
    }

    return {
      matchesStep,
      response: endpoint === "/users"
        ? {
            status: 201,
            statusText: "Created",
            title: "Minh was created",
            message: "POST sent new user data to /users, and the server added a row.",
            bodyLines: ['{', '  "id": 3,', '  "name": "Minh"', '}'],
            tone: "success",
            createdUser: "Minh",
            highlightKind: "users",
          }
        : {
            status: 201,
            statusText: "Created",
            title: "Product 12 was created",
            message: "The server received the correct POST /products request with a JSON body.",
            bodyLines: ['{', '  "id": 12,', '  "productId": 12,', '  "created": true', '}'],
            tone: "success",
            createdProductId: 12,
            highlightKind: "products",
          },
    };
  }

  return {
    matchesStep: false,
    response: {
      status: 405,
      statusText: "Method Not Allowed",
      title: "Unsupported method",
      message: "This server only handles GET, POST and DELETE in this lesson.",
      bodyLines: ['{', '  "error": "unsupported method"', '}'],
      tone: "warning",
    },
  };
}

function requestMatchesStep(workbench: WorkbenchState, step: RequestBuilderStep) {
  if (step.mode === "explore") return false;
  if (step.required.method && workbench.method !== step.required.method) return false;
  if (step.required.endpoint && workbench.endpoint !== step.required.endpoint) return false;
  if (step.required.body && workbench.body !== step.required.body) return false;
  return (step.required.headers ?? []).every(id => workbench.headers.includes(id));
}

function wrongBodyShape(resource: "users" | "products", requiredKey: string): { response: ServerResponse; matchesStep: false } {
  return {
    matchesStep: false,
    response: {
      status: 422,
      statusText: "Unprocessable Content",
      title: `The JSON does not match ${resource}`,
      message: `This endpoint needs a body with ${requiredKey}. Try the JSON block that matches the goal.`,
      bodyLines: ['{', `  "error": "missing ${requiredKey}"`, '}'],
      tone: "error",
      highlightKind: "body",
    },
  };
}

function applyResponseToDatabase(current: DatabaseState, response: ServerResponse): DatabaseState {
  if (response.createdUser) {
    const exists = current.users.some(user => user.name === response.createdUser);
    return {
      users: [
        ...current.users.map(user => ({ ...user, fresh: false })),
        ...(exists ? [] : [{ id: 3, name: response.createdUser, fresh: true }]),
      ],
      products: current.products.map(product => ({ ...product, fresh: false })),
    };
  }

  if (response.createdProductId) {
    const exists = current.products.some(product => product.id === response.createdProductId);
    return {
      users: current.users.map(user => ({ ...user, fresh: false })),
      products: [
        ...current.products.map(product => ({ ...product, fresh: false })),
        ...(exists ? [] : [{ id: response.createdProductId, name: `Product ${response.createdProductId}`, fresh: true }]),
      ],
    };
  }

  return clearFreshFlags(current);
}

function clearFreshFlags(database: DatabaseState): DatabaseState {
  return {
    users: database.users.map(user => ({ ...user, fresh: false })),
    products: database.products.map(product => ({ ...product, fresh: false })),
  };
}

function userListBody() {
  return ['{', '  "users": [', '    { "id": 1, "name": "Ada" },', '    { "id": 2, "name": "Linh" }', '  ]', '}'];
}

function productListBody() {
  return ['{', '  "products": [', '    { "id": 7, "name": "Notebook" }', '  ]', '}'];
}
