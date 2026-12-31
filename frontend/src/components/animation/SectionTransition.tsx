"use client";

import { useRef, useSyncExternalStore } from "react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";

interface SectionTransitionProps {
  children: React.ReactNode;
  fadeOut?: boolean;
  className?: string;
}

const subscribe = () => () => {};

export default function SectionTransition({
  children,
  fadeOut = true,
  className = "",
}: SectionTransitionProps) {
  const outerRef = useRef<HTMLDivElement>(null);
  const reducedPref = useReducedMotion();
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const prefersReducedMotion = mounted && reducedPref;

  const { scrollYProgress } = useScroll({
    target: outerRef,
    offset: ["start end", "end start"],
  });

  const smooth = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 26,
    mass: 0.3,
    restDelta: 0.0005,
  });

  const fadeBothOpacity = useTransform(
    smooth,
    [0, 0.16, 0.84, 1],
    [0.08, 1, 1, 0.18]
  );
  const fadeBothY = useTransform(smooth, [0, 0.16, 0.84, 1], [32, 0, 0, -24]);
  const fadeBothScale = useTransform(
    smooth,
    [0, 0.16, 0.84, 1],
    [0.985, 1, 1, 0.99]
  );

  const fadeInOpacity = useTransform(smooth, [0, 0.22], [0.05, 1]);
  const fadeInY = useTransform(smooth, [0, 0.22], [36, 0]);
  const fadeInScale = useTransform(smooth, [0, 0.22], [0.985, 1]);

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div ref={outerRef} className={className}>
      <motion.div
        style={{
          opacity: fadeOut ? fadeBothOpacity : fadeInOpacity,
          y: fadeOut ? fadeBothY : fadeInY,
          scale: fadeOut ? fadeBothScale : fadeInScale,
        }}
        className="w-full will-change-transform"
      >
        {children}
      </motion.div>
    </div>
  );
}
