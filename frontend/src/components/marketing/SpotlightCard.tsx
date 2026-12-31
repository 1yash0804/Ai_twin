"use client";

import { useRef, useState } from "react";
import Link from "next/link";

export function SpotlightCard({
  children,
  className = "",
  spotlightColor = "rgba(99, 102, 241, 0.16)",
  id,
}: {
  children: React.ReactNode;
  className?: string;
  spotlightColor?: string;
  id?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [opacity, setOpacity] = useState(0);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    setPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  };

  return (
    <div
      id={id}
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setOpacity(1)}
      onMouseLeave={() => setOpacity(0)}
      className={`relative overflow-hidden rounded-2xl bg-[#111114] border border-white/10 transition-colors duration-200 hover:border-white/20 ${className}`}
    >
      <div
        className="pointer-events-none absolute -inset-px transition-opacity duration-300"
        style={{
          opacity,
          background: `radial-gradient(520px circle at ${pos.x}px ${pos.y}px, ${spotlightColor}, transparent 42%)`,
        }}
      />
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}

export function ShimmerLink({
  href,
  children,
  className = "",
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={`group relative inline-flex items-center justify-center rounded-xl p-[1px] overflow-hidden focus:outline-none ${className}`}
    >
      <span
        className="absolute inset-[-1000%] animate-[spin_4s_linear_infinite] bg-[conic-gradient(from_90deg_at_50%_50%,#6366F1_0%,#10B981_45%,#27272A_60%,#6366F1_100%)]"
      />
      <span className="relative inline-flex h-full w-full items-center justify-center gap-1.5 rounded-[11px] bg-zinc-950 group-hover:bg-zinc-900 px-4 py-2 text-sm font-semibold text-white transition-colors">
        {children}
      </span>
    </Link>
  );
}
