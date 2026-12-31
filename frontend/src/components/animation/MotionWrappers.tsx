"use client";
import { motion } from "framer-motion";

export function FadeUp({
  children,
  delay = 0,
}: {
  children: React.ReactNode;
  delay?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{
        duration: 0.55,
        delay,
        ease: [0.22, 1, 0.36, 1],
      }}
    >
      {children}
    </motion.div>
  );
}

export function SlideIn({
  children,
  direction = "left",
  delay = 0,
  distance = 36,
}: {
  children: React.ReactNode;
  direction?: "left" | "right" | "up" | "down";
  delay?: number;
  distance?: number;
}) {
  const offset =
    direction === "left"
      ? { x: -distance, y: 0 }
      : direction === "right"
      ? { x: distance, y: 0 }
      : direction === "up"
      ? { x: 0, y: distance }
      : { x: 0, y: -distance };

  return (
    <motion.div
      initial={{ opacity: 0, ...offset }}
      whileInView={{ opacity: 1, x: 0, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{
        duration: 0.65,
        delay,
        ease: [0.22, 1, 0.36, 1],
      }}
    >
      {children}
    </motion.div>
  );
}

export function Stagger({
  children,
  interval = 0.08,
}: {
  children: React.ReactNode;
  interval?: number;
}) {
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.15 }}
      variants={{
        visible: {
          transition: {
            staggerChildren: interval,
          },
        },
      }}
    >
      {children}
    </motion.div>
  );
}

export function AmbientBackdrop() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none select-none">
      {/* Subtle architectural dot/line grid */}
      <div
        className="absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            "radial-gradient(rgba(99,102,241,0.18) 1px, transparent 1px)",
          backgroundSize: "28px 28px",
        }}
      />
      {/* Soft animated warm indigo glow */}
      <motion.div
        animate={{ x: [0, 32, -16, 0], y: [0, -24, 18, 0] }}
        transition={{ duration: 18, repeat: Infinity, ease: "easeInOut" }}
        className="absolute -top-28 -left-24 w-[480px] h-[480px] rounded-full bg-indigo-200/40 blur-[110px]"
      />
      {/* Soft animated emerald-teal glow */}
      <motion.div
        animate={{ x: [0, -28, 20, 0], y: [0, 22, -18, 0] }}
        transition={{ duration: 22, repeat: Infinity, ease: "easeInOut" }}
        className="absolute top-1/3 -right-24 w-[420px] h-[420px] rounded-full bg-emerald-200/35 blur-[110px]"
      />
      {/* Soft warm amber glow */}
      <motion.div
        animate={{ x: [0, 20, -20, 0], y: [0, -14, 14, 0] }}
        transition={{ duration: 20, repeat: Infinity, ease: "easeInOut" }}
        className="absolute -bottom-24 left-1/3 w-[360px] h-[360px] rounded-full bg-amber-200/30 blur-[110px]"
      />
    </div>
  );
}
