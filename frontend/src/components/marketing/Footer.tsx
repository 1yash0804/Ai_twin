"use client";

import Link from "next/link";
import { motion } from "framer-motion";

export default function Footer() {
  return (
    <footer className="w-full border-t border-white/[0.08] bg-[#070708]">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        className="max-w-[1400px] mx-auto px-6 lg:px-10 py-8 flex flex-col lg:flex-row items-center justify-between gap-5 text-xs text-[#8E8E93]"
      >
        <div className="flex items-center gap-4">
          <Link
            href="/"
            className="flex items-center gap-2 font-semibold tracking-tight text-white hover:opacity-85 transition-opacity"
          >
            <span className="w-6 h-6 rounded-md bg-white text-[#06070A] flex items-center justify-center text-[11px] font-bold">
              TL
            </span>
            <span>
              Twin<span className="text-indigo-400">Labs</span>
            </span>
          </Link>
          <span className="text-white/15 hidden sm:inline">|</span>
          <span className="hidden sm:inline font-mono text-[10px] tracking-[0.12em] text-zinc-500">
            RSA-2048 · AES-256-GCM · 0B Server Storage
          </span>
        </div>

        <nav className="flex flex-wrap items-center justify-center gap-6">
          <Link href="#how-it-works" className="hover:text-white transition-colors">
            Pipeline
          </Link>
          <Link href="#vault" className="hover:text-white transition-colors">
            Security
          </Link>
          <Link href="#sandbox" className="hover:text-white transition-colors">
            Sandbox
          </Link>
          <Link href="/login" className="hover:text-white transition-colors">
            Log in
          </Link>
          <Link
            href="/signup"
            className="text-white font-medium hover:text-emerald-400 transition-colors"
          >
            Sign up
          </Link>
        </nav>

        <span className="font-mono text-[11px] text-[#8E8E93]">
          © {new Date().getFullYear()} TwinLabs
        </span>
      </motion.div>
    </footer>
  );
}
