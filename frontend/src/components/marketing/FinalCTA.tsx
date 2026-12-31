"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Sparkles } from "lucide-react";
import SectionTransition from "@/components/animation/SectionTransition";
import { loginDemo } from "@/lib/api";
import { saveToken } from "@/lib/auth";

const EASE_CINEMATIC = [0.22, 1, 0.36, 1] as const;

const LaunchStage3D = dynamic(() => import("./LaunchStage3D"), {
  ssr: false,
  loading: () => <div className="pointer-events-none absolute inset-0 bg-[#070708]" />,
});

const REVEAL_CONTAINER = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.07,
      delayChildren: 0.05,
    },
  },
};

const REVEAL_ITEM = {
  hidden: { opacity: 0, y: 18, filter: "blur(4px)" },
  visible: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { duration: 0.58, ease: EASE_CINEMATIC },
  },
};

export default function FinalCTA() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [inputFocused, setInputFocused] = useState(false);
  const [ctaHovered, setCtaHovered] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  const handleDemoLaunch = async () => {
    setDemoLoading(true);
    try {
      const session = await loginDemo();
      saveToken(session.access_token);
      localStorage.setItem("username", session.username);
      router.push("/dashboard");
    } catch {
      router.push("/login");
    } finally {
      setDemoLoading(false);
    }
  };

  const ctaEngaged = inputFocused || ctaHovered;

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (trimmed) {
      router.push(`/signup?email=${encodeURIComponent(trimmed)}`);
    } else {
      router.push("/signup");
    }
  };

  return (
    <section className="relative w-full min-h-[76vh] flex items-center bg-[#070708] border-t border-white/[0.08] overflow-hidden">
      {/* Full-bleed reactive 3D Vault Portal + scrolling perspective grid */}
      <LaunchStage3D boosted={ctaEngaged} />

      {/* Directional obsidian scrim keeps left copy razor sharp while 3D shines right */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-r from-[#070708]/95 via-[#070708]/75 to-[#070708]/20"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-28 z-[1] bg-gradient-to-t from-[#070708] to-transparent"
      />

      {/* Full-bleed architectural content grid */}
      <SectionTransition fadeOut={false} className="relative z-10 w-full">
        <div className="w-full max-w-[1400px] mx-auto px-6 lg:px-10 py-16 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Left: Commanding headline + inline quick-start bar */}
          <motion.div
            variants={REVEAL_CONTAINER}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
            className="lg:col-span-7 space-y-6"
          >
            <motion.p
              variants={REVEAL_ITEM}
              className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.22em] text-emerald-400"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              06 / Start in 30 Seconds
            </motion.p>

            <motion.h2
              variants={REVEAL_ITEM}
              className="text-4xl sm:text-5xl lg:text-[3.5rem] font-semibold tracking-tight leading-[1.04] text-white max-w-2xl"
            >
              Stop scrolling noise.
              <br />
              <span className="text-[#8E8E93]">Start with local memory.</span>
            </motion.h2>

            <motion.p
              variants={REVEAL_ITEM}
              className="text-base text-[#94A3B8] max-w-lg leading-relaxed"
            >
              Create your encrypted workspace, link Telegram or WhatsApp in one
              click, and never lose another commitment.
            </motion.p>

            {/* Inline quick-start email bar (no heavy outer box) */}
            <motion.form
              variants={REVEAL_ITEM}
              onSubmit={handleSubmit}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 max-w-lg pt-2"
            >
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onFocus={() => setInputFocused(true)}
                onBlur={() => setInputFocused(false)}
                placeholder="Enter your email to begin..."
                aria-label="Email address"
                className="flex-1 min-w-0 bg-[#0B0D12]/90 backdrop-blur-md border border-white/[0.14] focus:border-emerald-400/60 rounded-full px-5 py-3.5 text-sm text-white placeholder-[#71717A] outline-none transition-colors"
              />
              <button
                type="submit"
                onMouseEnter={() => setCtaHovered(true)}
                onMouseLeave={() => setCtaHovered(false)}
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-white text-[#070708] text-sm font-semibold hover:bg-zinc-200 transition-colors shrink-0 whitespace-nowrap"
              >
                Create Free Twin
                <ArrowRight size={15} />
              </button>
            </motion.form>

            <motion.div
              variants={REVEAL_ITEM}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#8E8E93]"
            >
              <button
                type="button"
                onClick={() => void handleDemoLaunch()}
                disabled={demoLoading}
                className="text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1.5 font-semibold transition-colors disabled:opacity-60"
              >
                <Sparkles size={12} />
                {demoLoading ? "Launching demo..." : "Try 1-Click Live Demo"}
              </button>
              <span className="text-white/20">·</span>
              <span>Instant Setup &amp; Email OTP available</span>
              <span className="text-white/20">·</span>
              <Link
                href="/login"
                className="text-zinc-200 hover:text-white inline-flex items-center gap-1 font-medium transition-colors"
              >
                Already have a vault? Log in <ArrowRight size={12} />
              </Link>
            </motion.div>

            {/* Minimal inline typographic guarantee strip */}
            <motion.div
              variants={REVEAL_ITEM}
              className="pt-6 border-t border-white/[0.1] grid grid-cols-3 gap-6 max-w-lg"
            >
              <div>
                <p className="text-lg sm:text-xl font-semibold tracking-tight text-white">
                  30 sec
                </p>
                <p className="text-[11px] font-mono text-[#8E8E93] mt-0.5">
                  1-click TG &amp; WA link
                </p>
              </div>
              <div>
                <p className="text-lg sm:text-xl font-semibold tracking-tight text-emerald-400">
                  0 bytes
                </p>
                <p className="text-[11px] font-mono text-[#8E8E93] mt-0.5">
                  Server history retained
                </p>
              </div>
              <div>
                <p className="text-lg sm:text-xl font-semibold tracking-tight text-white">
                  RSA-2048
                </p>
                <p className="text-[11px] font-mono text-[#8E8E93] mt-0.5">
                  Client-side local vault
                </p>
              </div>
            </motion.div>
          </motion.div>

          {/* Right: Open window above for 3D Vault Portal + translucent HUD readout below */}
          <motion.div
            initial={{ opacity: 0, x: 18, filter: "blur(4px)" }}
            whileInView={{ opacity: 1, x: 0, filter: "blur(0px)" }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.65, delay: 0.35, ease: EASE_CINEMATIC }}
            className="lg:col-span-5 hidden lg:flex flex-col items-end justify-end self-end pb-2 min-h-[380px]"
          >
            <div className="border-l border-emerald-400/50 pl-4 space-y-2.5 max-w-xs backdrop-blur-[2px]">
              <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-emerald-400">
                Onboarding Sequence
              </p>
              <div className="space-y-2 text-xs">
                <p className="flex items-start gap-2.5 text-zinc-200">
                  <span className="font-mono text-emerald-400 text-[11px]">01</span>
                  <span>Workspace + Email OTP or Instant</span>
                </p>
                <p className="flex items-start gap-2.5 text-zinc-300">
                  <span className="font-mono text-emerald-400 text-[11px]">02</span>
                  <span>Connect Telegram / WhatsApp</span>
                </p>
                <p className="flex items-start gap-2.5 text-zinc-300">
                  <span className="font-mono text-emerald-400 text-[11px]">03</span>
                  <span>Generate local RSA-2048 keypair</span>
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </SectionTransition>
    </section>
  );
}
