"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowDown, ArrowRight, Lock, ShieldCheck, MessageSquare } from "lucide-react";
import { HeroMockup } from "./HeroMockup";

export default function Hero() {
  return (
    <section className="relative pt-8 pb-14 lg:pt-12 lg:pb-16">
      <div className="max-w-6xl mx-auto px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left Column (~45% -> 5 cols) */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
            className="lg:col-span-5 space-y-5"
          >
            {/* Compact pill badge */}
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/[0.04] border border-white/10 text-xs font-medium text-zinc-300">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
              </span>
              Local-First AI Twin for Telegram &amp; WhatsApp
            </div>

            {/* Punchy 2-3 line headline */}
            <h1 className="text-4xl lg:text-[3.1rem] font-semibold tracking-tight leading-[1.06] text-white">
              Turn chaotic chats into{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 via-indigo-300 to-emerald-400">
                structured memory.
              </span>
            </h1>

            {/* Tight 2-line subheadline */}
            <p className="text-sm sm:text-base text-zinc-400 leading-relaxed">
              TwinLabs listens to group chats and voice notes, extracts Tasks &amp;
              Memories into an encrypted local vault, and drafts replies in your exact
              voice.
            </p>

            {/* Primary + Secondary CTAs */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/signup"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-sm font-semibold transition-all shadow-[0_0_28px_rgba(99,102,241,0.4)] hover:shadow-[0_0_36px_rgba(99,102,241,0.6)]"
              >
                Start Free — Connect Chat
                <ArrowRight size={15} />
              </Link>
              <Link
                href="#workspace"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-zinc-200 text-sm font-semibold transition-colors"
              >
                Try Live Demo
                <ArrowDown size={14} className="text-zinc-400" />
              </Link>
            </div>

            {/* Compact trust strip */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 text-[11px] font-mono text-zinc-400">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck size={13} className="text-emerald-400 shrink-0" />
                0B Server Storage
              </span>
              <span className="text-zinc-700">•</span>
              <span className="inline-flex items-center gap-1.5">
                <Lock size={13} className="text-indigo-400 shrink-0" />
                RSA-2048 + AES-256
              </span>
              <span className="text-zinc-700">•</span>
              <span className="inline-flex items-center gap-1.5">
                <MessageSquare size={13} className="text-zinc-300 shrink-0" />
                Telegram &amp; WhatsApp
              </span>
            </div>
          </motion.div>

          {/* Right Column (~55% -> 7 cols) — Live Interactive Sandbox */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.08, ease: "easeOut" }}
            className="lg:col-span-7"
          >
            <HeroMockup />
          </motion.div>
        </div>
      </div>
    </section>
  );
}
