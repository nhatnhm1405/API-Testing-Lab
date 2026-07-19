import { useReducedMotion } from "motion/react";

export type MotionDirection = "forward" | "backward" | "neutral";
export type PageMotionKind = "standard" | "path-launch" | "instant";

export interface PageMotionConfig {
  kind: PageMotionKind;
  direction: MotionDirection;
  entryId: number;
  shouldFocusHeading: boolean;
}

export const motionDurations = {
  instant: 0.1,
  fast: 0.16,
  base: 0.24,
  slow: 0.32,
} as const;

export const motionEasings = {
  standard: [0.2, 0.8, 0.2, 1] as [number, number, number, number],
  enter: [0.16, 1, 0.3, 1] as [number, number, number, number],
  exit: [0.4, 0, 1, 1] as [number, number, number, number],
} as const;

export function useReducedMotionPreference() {
  const prefersReducedMotion = useReducedMotion() === true;
  const motionOverride =
    typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("motion");

  if (motionOverride === "full") return false;
  if (motionOverride === "reduced") return true;
  return prefersReducedMotion;
}

export function createPageMotionConfig(
  kind: PageMotionKind,
  direction: MotionDirection,
  entryId: number,
  shouldFocusHeading: boolean
): PageMotionConfig {
  return { kind, direction, entryId, shouldFocusHeading };
}

function directionMultiplier(direction: MotionDirection) {
  if (direction === "backward") return -1;
  return 1;
}

export const pageMotionVariants = {
  initial: ({ kind, direction, reducedMotion }: PageMotionConfig & { reducedMotion: boolean }) => {
    if (kind === "instant") return { opacity: 1, x: 0, y: 0, scale: 1 };
    if (reducedMotion) return { opacity: 0, x: 0, y: 0, scale: 1 };

    const dir = directionMultiplier(direction);
    if (kind === "path-launch") return { opacity: 0, x: 32, y: 0, scale: 0.992 };
    return { opacity: 0, x: 0, y: 10 * dir, scale: 1 };
  },
  animate: { opacity: 1, x: 0, y: 0, scale: 1 },
  exit: ({ kind, direction, reducedMotion }: PageMotionConfig & { reducedMotion: boolean }) => {
    if (kind === "instant") return { opacity: 1, x: 0, y: 0, scale: 1 };
    if (reducedMotion) return { opacity: 0, x: 0, y: 0, scale: 1 };

    const dir = directionMultiplier(direction);
    if (kind === "path-launch") return { opacity: 0, x: -14, y: 0, scale: 0.996 };
    return { opacity: 0, x: 0, y: -7 * dir, scale: 1 };
  },
};

export function pageMotionTransition(config: PageMotionConfig, reducedMotion: boolean) {
  if (config.kind === "instant") return { duration: 0 };
  if (reducedMotion) return { duration: motionDurations.instant, ease: "linear" as const };
  if (config.kind === "path-launch") return { duration: motionDurations.slow, ease: motionEasings.enter };
  return { duration: motionDurations.base, ease: motionEasings.standard };
}
