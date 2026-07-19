import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useAnimationControls } from "motion/react";
import { motionEasings } from "../lib/motion";
import { Mascot } from "./Mascot";

export type LaunchOriginRect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export type LessonLaunchPhase =
  | "preparing"
  | "covering"
  | "flying"
  | "revealing-lesson"
  | "landing"
  | "complete"
  | "cancelled";

type Point = {
  x: number;
  y: number;
};

interface LessonLaunchTransitionProps {
  seq: number;
  originRect?: LaunchOriginRect;
  lessonReady: boolean;
  onMidpoint: (seq: number) => void;
  onComplete: (seq: number) => void;
}

const MASCOT_BOX = 92;
const MIDPOINT_MS = 700;
const COMPLETE_MS = 1650;

function getViewport() {
  if (typeof window === "undefined") return { width: 1280, height: 720 };
  return { width: window.innerWidth, height: window.innerHeight };
}

function rectToPoint(rect: LaunchOriginRect | undefined, viewport: { width: number; height: number }): Point {
  if (!rect) {
    return {
      x: viewport.width * 0.58,
      y: Math.max(170, viewport.height * 0.38),
    };
  }

  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
}

function defaultLandingPoint(viewport: { width: number; height: number }): Point {
  return {
    x: Math.min(Math.max(58, viewport.width * 0.045), 86),
    y: Math.max(92, viewport.height - 58),
  };
}

function readLessonAnchor(): Point | null {
  if (typeof document === "undefined") return null;
  const anchor = document.querySelector<HTMLElement>("[data-lesson-mascot-anchor]");
  if (!anchor) return null;
  const rect = anchor.getBoundingClientRect();
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
}

export function LessonLaunchTransition({
  seq,
  originRect,
  lessonReady,
  onMidpoint,
  onComplete,
}: LessonLaunchTransitionProps) {
  const controls = useAnimationControls();
  const [phase, setPhase] = useState<LessonLaunchPhase>("preparing");
  const [viewport, setViewport] = useState(getViewport);
  const targetRef = useRef<Point>(defaultLandingPoint(viewport));
  const onMidpointRef = useRef(onMidpoint);
  const onCompleteRef = useRef(onComplete);

  const origin = useMemo(() => rectToPoint(originRect, viewport), [originRect, viewport]);
  const originScale = originRect ? Math.min(0.86, Math.max(0.62, originRect.width / MASCOT_BOX)) : 0.72;

  useEffect(() => {
    onMidpointRef.current = onMidpoint;
    onCompleteRef.current = onComplete;
  }, [onComplete, onMidpoint]);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const handleResize = () => {
      setViewport(getViewport());
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    targetRef.current = defaultLandingPoint(viewport);
  }, [viewport]);

  useEffect(() => {
    if (phase !== "revealing-lesson" && phase !== "landing") return undefined;
    if (typeof window === "undefined") return undefined;

    const rafIds: number[] = [];
    const timeoutIds: number[] = [];
    const measure = () => {
      const anchorPoint = readLessonAnchor();
      if (anchorPoint) targetRef.current = anchorPoint;
    };

    rafIds.push(window.requestAnimationFrame(measure));
    [80, 170, 300, 460].forEach(delay => {
      timeoutIds.push(window.setTimeout(measure, delay));
    });

    return () => {
      rafIds.forEach(id => window.cancelAnimationFrame(id));
      timeoutIds.forEach(id => window.clearTimeout(id));
    };
  }, [phase, lessonReady]);

  useEffect(() => {
    if (typeof window === "undefined") {
      onMidpoint(seq);
      onComplete(seq);
      return undefined;
    }

    const timeouts = [
      window.setTimeout(() => setPhase("covering"), 120),
      window.setTimeout(() => setPhase("flying"), 250),
      window.setTimeout(() => {
        setPhase("revealing-lesson");
        onMidpointRef.current(seq);
      }, MIDPOINT_MS),
      window.setTimeout(() => setPhase("landing"), 1050),
      window.setTimeout(() => {
        setPhase("complete");
        onCompleteRef.current(seq);
      }, COMPLETE_MS),
    ];

    return () => {
      timeouts.forEach(id => window.clearTimeout(id));
    };
  }, [seq]);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      const startX = origin.x - MASCOT_BOX / 2;
      const startY = origin.y - MASCOT_BOX / 2;
      const firstLift = {
        x: startX + Math.min(18, viewport.width * 0.012),
        y: startY + 8,
      };
      const landingFallback = targetRef.current;
      const controlA = {
        x: origin.x + (landingFallback.x - origin.x) * 0.22,
        y: Math.min(origin.y, landingFallback.y) - Math.max(115, viewport.height * 0.18),
      };
      const controlB = {
        x: origin.x + (landingFallback.x - origin.x) * 0.78,
        y: Math.min(origin.y, landingFallback.y) - Math.max(70, viewport.height * 0.1),
      };

      await controls.start({
        opacity: 1,
        x: startX,
        y: startY + 7,
        scaleX: originScale * 1.06,
        scaleY: originScale * 0.82,
        rotate: 0,
        transition: { duration: 0.12, ease: motionEasings.exit },
      });
      if (cancelled) return;

      await controls.start({
        x: firstLift.x,
        y: firstLift.y,
        scaleX: originScale * 0.98,
        scaleY: originScale * 1.04,
        rotate: -4,
        transition: { duration: 0.13, ease: motionEasings.enter },
      });
      if (cancelled) return;

      await controls.start({
        x: [
          firstLift.x,
          controlA.x - MASCOT_BOX / 2,
          controlB.x - MASCOT_BOX / 2,
          landingFallback.x - MASCOT_BOX / 2,
        ],
        y: [
          firstLift.y,
          controlA.y - MASCOT_BOX / 2,
          controlB.y - MASCOT_BOX / 2,
          landingFallback.y - MASCOT_BOX / 2 - 34,
        ],
        scaleX: [originScale, 1.02, 0.96, 0.78],
        scaleY: [originScale, 1.04, 0.98, 0.78],
        rotate: [-4, 12, -8, 2],
        transition: {
          duration: 0.8,
          times: [0, 0.32, 0.72, 1],
          ease: motionEasings.enter,
        },
      });
      if (cancelled) return;

      const landing = targetRef.current;
      await controls.start({
        x: landing.x - MASCOT_BOX / 2,
        y: landing.y - MASCOT_BOX / 2,
        scaleX: 0.72,
        scaleY: 0.72,
        rotate: 0,
        transition: { duration: 0.4, ease: motionEasings.enter },
      });
      if (cancelled) return;

      await controls.start({
        opacity: 0,
        scaleX: 0.66,
        scaleY: 0.66,
        transition: { duration: 0.18, ease: "linear" },
      });
    };

    controls.set({
      opacity: 1,
      x: origin.x - MASCOT_BOX / 2,
      y: origin.y - MASCOT_BOX / 2,
      scaleX: originScale,
      scaleY: originScale,
      rotate: 0,
    });
    void run();

    return () => {
      cancelled = true;
      controls.stop();
    };
  }, [controls, origin.x, origin.y, originScale, viewport.height, viewport.width]);

  const overlayOpacity = phase === "complete" ? 0 : phase === "landing" ? 0 : 1;
  const showTrail = phase === "flying" || phase === "revealing-lesson" || phase === "landing";

  return (
    <>
      <style>
        {`
          @keyframes atl-launch-trail-flow {
            0% { transform: scaleX(.2); opacity: 0; }
            22% { opacity: .64; }
            72% { transform: scaleX(1); opacity: .42; }
            100% { transform: scaleX(.72); opacity: 0; }
          }

          @keyframes atl-launch-spark {
            0%, 100% { opacity: 0; transform: translate3d(0,0,0) scale(.7); }
            38% { opacity: .85; transform: translate3d(-14px,-8px,0) scale(1); }
            72% { opacity: .25; transform: translate3d(-28px,8px,0) scale(.82); }
          }
        `}
      </style>

      <motion.div
        aria-hidden="true"
        initial={{ opacity: 1 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.12, ease: "linear" }}
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 60,
          pointerEvents: "auto",
          overflow: "hidden",
        }}
      >
        <motion.div
          initial={false}
          animate={{ opacity: overlayOpacity }}
          transition={{
            duration: phase === "landing" ? 0.4 : 0.23,
            delay: phase === "landing" ? 0.2 : 0,
            ease: "linear",
          }}
          style={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(circle at 50% 38%, rgba(78, 115, 255, 0.2), rgba(16, 17, 23, 0.98) 34%), linear-gradient(180deg, #101117 0%, #171922 55%, #0E1016 100%)",
          }}
        />

        <motion.div
          animate={controls}
          style={{
            position: "fixed",
            left: 0,
            top: 0,
            width: MASCOT_BOX,
            height: MASCOT_BOX,
            pointerEvents: "none",
            transformOrigin: "50% 82%",
            filter: "drop-shadow(0 18px 24px rgba(217,119,87,.34))",
          }}
        >
          <motion.div
            initial={false}
            animate={showTrail ? { opacity: 1 } : { opacity: 0 }}
            transition={{ duration: 0.16 }}
            style={{
              position: "absolute",
              right: 58,
              top: 36,
              width: 168,
              height: 26,
              transformOrigin: "100% 50%",
              transform: "rotate(-10deg)",
              borderRadius: 999,
              background:
                "linear-gradient(90deg, rgba(217,119,87,0), rgba(217,119,87,.44), rgba(46,91,255,.34), rgba(255,255,255,.46))",
              filter: "blur(7px)",
              animation: showTrail ? "atl-launch-trail-flow .74s ease-out infinite" : undefined,
            }}
          />
          {[0, 1, 2].map(i => (
            <span
              key={i}
              style={{
                position: "absolute",
                left: 12 - i * 12,
                top: 38 + i * 10,
                width: 6 - i,
                height: 6 - i,
                borderRadius: "50%",
                background: i === 1 ? "#8B5CF6" : "#FFFFFF",
                boxShadow: "0 0 12px rgba(255,255,255,.7)",
                opacity: showTrail ? 1 : 0,
                animation: showTrail ? `atl-launch-spark .9s ease-out ${i * 0.12}s infinite` : undefined,
              }}
            />
          ))}
          <Mascot state="idle" size="lg" animated={false} />
        </motion.div>
      </motion.div>
    </>
  );
}
