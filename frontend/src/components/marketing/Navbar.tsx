"use client";

import Link from "next/link";
import { motion, useScroll, useSpring } from "framer-motion";

export default function Navbar() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 28,
    restDelta: 0.001,
  });

  return (
    <header className="fixed top-0 left-0 right-0 z-50 h-16 bg-[#06070A]/75 backdrop-blur-xl border-b border-white/[0.08]">
      <div className="max-w-6xl mx-auto h-full px-6 flex items-center justify-between gap-6">
        <Link
          href="/"
          className="flex items-center gap-2 text-sm font-semibold tracking-tight text-white hover:opacity-85 transition-opacity"
        >
          <span className="w-6 h-6 rounded-md bg-white text-[#06070A] flex items-center justify-center text-[11px] font-bold">
            TL
          </span>
          <span>
            Twin<span className="text-indigo-400">Labs</span>
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-8 text-xs font-medium text-slate-400">
          <Link href="#extraction" className="hover:text-white transition-colors">
            How it works
          </Link>
          <Link href="#vault" className="hover:text-white transition-colors">
            Security
          </Link>
          <Link href="#sandbox" className="hover:text-white transition-colors">
            Try it
          </Link>
        </nav>

        <div className="flex items-center gap-5">
          <Link
            href="/login"
            className="text-xs font-medium text-slate-400 hover:text-white transition-colors"
          >
            Log in
          </Link>
          <Link
            href="/signup"
            className="px-4 py-2 rounded-full bg-white text-[#06070A] text-xs font-semibold hover:bg-slate-200 transition-colors"
          >
            Get Started
          </Link>
        </div>
      </div>

      {/* Smooth Scroll Progress Aurora Line */}
      <motion.div
        style={{ scaleX }}
        className="h-[1.5px] w-full origin-left bg-gradient-to-r from-indigo-400 via-emerald-400 to-amber-300"
      />
    </header>
  );
}
