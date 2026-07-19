import type { CSSProperties } from "react";
import { motion } from "motion/react";
import { motionDurations, motionEasings } from "../lib/motion";
import { Mascot } from "./Mascot";

export type MascotMotionState = "idle" | "hover" | "preparing" | "launching" | "hidden";

interface ActiveNodeMascotProps {
  nodeId: string;
  state: MascotMotionState;
  size: number;
  floatGap?: number;
  style?: CSSProperties;
}

const BASE_MASCOT_SIZE = 110;
const idleDuration = 2.4;

function getBodyAnimation(state: MascotMotionState) {
  if (state === "hover") {
    return { opacity: 1, y: [0, -4, 0], rotate: [0, 0.8, 0], scale: [1, 1.012, 1] };
  }

  if (state === "preparing") {
    return { opacity: 1, y: 2, scaleX: 1.03, scaleY: 0.96 };
  }

  if (state === "launching") {
    return {
      opacity: [1, 1, 0],
      x: [0, 48, 170],
      y: [0, -8, -18],
      rotate: [0, 4, 11],
      scale: [1, 1.04, 0.9],
    };
  }

  if (state === "hidden") {
    return { opacity: 0 };
  }

  return {
    opacity: 1,
    y: [0, -4, 0],
    rotate: [0, -0.45, 0.45, 0],
    scaleX: [1, 0.994, 1],
    scaleY: [1, 1.018, 1],
  };
}

function getBodyTransition(state: MascotMotionState) {
  if (state === "idle") {
    return {
      duration: idleDuration,
      ease: "easeInOut" as const,
      repeat: Infinity,
    };
  }

  if (state === "hover") {
    return {
      duration: 1.25,
      ease: "easeInOut" as const,
      repeat: Infinity,
    };
  }

  if (state === "preparing") {
    return { duration: 0.09, ease: motionEasings.exit };
  }

  if (state === "launching") {
    return { duration: 0.42, ease: motionEasings.enter };
  }

  return { duration: motionDurations.fast, ease: motionEasings.standard };
}

function getShadowAnimation(state: MascotMotionState) {
  if (state === "hover") {
    return { opacity: [0.18, 0.24, 0.18], scaleX: [1, 0.92, 1] };
  }

  if (state === "preparing") {
    return { opacity: 0.24, scaleX: 1.12 };
  }

  if (state === "launching") {
    return { opacity: [0.18, 0.12, 0], scaleX: [1, 0.72, 0.26], x: [0, 44, 130] };
  }

  if (state === "hidden") {
    return { opacity: 0 };
  }

  return { opacity: [0.18, 0.12, 0.18], scaleX: [1, 1.08, 1] };
}

function getShadowTransition(state: MascotMotionState) {
  if (state === "idle") {
    return {
      duration: idleDuration,
      ease: "easeInOut" as const,
      repeat: Infinity,
    };
  }

  return getBodyTransition(state);
}

export function ActiveNodeMascot({ nodeId, state, size, floatGap = 0, style }: ActiveNodeMascotProps) {
  const mascotScale = size / BASE_MASCOT_SIZE;

  return (
    <div
      aria-hidden
      data-active-node-mascot={nodeId}
      data-mascot-state={state}
      style={{
        width: size,
        height: size + floatGap,
        pointerEvents: "none",
        ...style,
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: -8, scale: 0.97 }}
        animate={state === "hidden" ? { opacity: 0 } : { opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: motionDurations.slow, ease: motionEasings.enter }}
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          transformOrigin: "50% 100%",
        }}
      >
        <motion.span
          animate={getShadowAnimation(state)}
          transition={getShadowTransition(state)}
          style={{
            position: "absolute",
            left: "26%",
            right: "26%",
            bottom: -2,
            height: "8%",
            borderRadius: 999,
            background: "rgba(20, 24, 38, 0.2)",
            filter: "blur(2px)",
            transformOrigin: "50% 50%",
          }}
        />

        <motion.div
          animate={getBodyAnimation(state)}
          transition={getBodyTransition(state)}
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: floatGap,
            height: size,
            transformOrigin: "50% 86%",
          }}
        >
          <motion.div
            animate={state === "idle" ? { rotate: [0, 0, -1.1, 1.1, 0, 0] } : { rotate: 0 }}
            transition={
              state === "idle"
                ? {
                    duration: 6.8,
                    ease: "easeInOut",
                    repeat: Infinity,
                    times: [0, 0.42, 0.48, 0.54, 0.6, 1],
                  }
                : { duration: motionDurations.fast, ease: motionEasings.standard }
            }
            style={{
              width: "100%",
              height: "100%",
              transformOrigin: "50% 86%",
            }}
          >
            <div
              style={{
                position: "absolute",
                left: "50%",
                bottom: 0,
                width: BASE_MASCOT_SIZE,
                height: BASE_MASCOT_SIZE,
                transform: "translateX(-50%)",
              }}
            >
              <div
                style={{
                  width: BASE_MASCOT_SIZE,
                  height: BASE_MASCOT_SIZE,
                  transform: `scale(${mascotScale})`,
                  transformOrigin: "50% 86%",
                }}
              >
                <Mascot state="idle" size="lg" animated={false} />
              </div>
            </div>
          </motion.div>
        </motion.div>
      </motion.div>
    </div>
  );
}
