"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Lock,
  MessageCircle,
  Mic,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import SectionTransition from "@/components/animation/SectionTransition";

const EASE_CINEMATIC = [0.22, 1, 0.36, 1] as const;

type StepId = "connect" | "extract" | "seal" | "approve";

type StepItem = {
  id: StepId;
  num: string;
  title: string;
  summary: string;
  tag: string;
  accentBar: string;
  accentText: string;
  stateLabel: string;
  spec: string;
};

const STEPS: StepItem[] = [
  {
    id: "connect",
    num: "01",
    title: "Connect in one tap",
    summary: "Link Telegram Bot or WhatsApp number. No exports or extensions.",
    tag: "30s setup",
    accentBar: "bg-sky-400",
    accentText: "text-sky-400",
    stateLabel: "HANDSHAKE ACTIVE",
    spec: "Telegram Deep Link (/start) · WhatsApp Cloud API · Auto-polling",
  },
  {
    id: "extract",
    num: "02",
    title: "Transcribe & extract",
    summary: "Groq Whisper decodes voice notes; Neural Core pulls tasks & facts.",
    tag: "< 400ms",
    accentBar: "bg-amber-400",
    accentText: "text-amber-300",
    stateLabel: "LIVE PARSING",
    spec: "Groq Whisper v3 Turbo · Structured task, deadline & memory extraction",
  },
  {
    id: "seal",
    num: "03",
    title: "Seal on your device",
    summary: "Encrypted via your browser's RSA-2048 + AES-256-GCM key, then wiped.",
    tag: "0B retained",
    accentBar: "bg-emerald-400",
    accentText: "text-emerald-400",
    stateLabel: "ZERO-HISTORY SEAL",
    spec: "WebCrypto SubtleCrypto · Non-extractable private key · Offline IndexedDB sync",
  },
  {
    id: "approve",
    num: "04",
    title: "Approve in your voice",
    summary: "LoRA drafts match your tone. Nothing sends without your click.",
    tag: "You decide",
    accentBar: "bg-indigo-400",
    accentText: "text-indigo-300",
    stateLabel: "DRAFT-AND-APPROVE",
    spec: "Per-user LoRA style adapter · Human-in-the-loop · 0 auto-sends",
  },
];

const WAVE_HEIGHTS = [22, 44, 30, 58, 40, 68, 34, 52, 26, 62, 38, 48, 28, 56, 36, 46];

function ConnectSchematic() {
  return (
    <div className="w-full max-w-xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-6">
      <div className="w-full sm:w-52 space-y-4">
        <div className="pl-3.5 border-l-2 border-sky-400 py-1 space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <Send size={13} className="text-sky-400" />
            <span>Telegram Bot</span>
          </div>
          <p className="text-[11px] font-mono text-[#8E8E93]">/start · Groups synced</p>
        </div>

        <div className="pl-3.5 border-l-2 border-emerald-400 py-1 space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <MessageCircle size={13} className="text-emerald-400" />
            <span>WhatsApp Cloud</span>
          </div>
          <p className="text-[11px] font-mono text-[#8E8E93]">+91 · Voice notes live</p>
        </div>
      </div>

      {/* Animated dashed SVG handshake paths */}
      <div className="hidden sm:flex flex-1 items-center justify-center min-w-[110px]">
        <svg viewBox="0 0 140 120" className="w-full h-28 overflow-visible">
          <path
            d="M 0 28 C 60 28, 70 60, 140 60"
            fill="none"
            stroke="rgba(56,189,248,0.38)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <path
            d="M 0 92 C 60 92, 70 60, 140 60"
            fill="none"
            stroke="rgba(16,185,129,0.38)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <motion.circle
            r="3.5"
            fill="#38BDF8"
            animate={{ cx: [0, 70, 140], cy: [28, 46, 60], opacity: [0, 1, 0] }}
            transition={{ duration: 1.9, repeat: Infinity, ease: "easeInOut" }}
          />
          <motion.circle
            r="3.5"
            fill="#10B981"
            animate={{ cx: [0, 70, 140], cy: [92, 74, 60], opacity: [0, 1, 0] }}
            transition={{ duration: 1.9, delay: 0.7, repeat: Infinity, ease: "easeInOut" }}
          />
        </svg>
      </div>

      {/* Relay endpoint */}
      <div className="w-full sm:w-52 space-y-2 border-y sm:border-y-0 sm:border-l border-white/15 py-4 sm:py-2 sm:pl-5">
        <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.18em] text-emerald-400">
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          Connected
        </div>
        <p className="text-base font-semibold text-white tracking-tight">
          TwinLabs Relay
        </p>
        <p className="text-[11px] font-mono text-[#8E8E93]">
          POLLING · AUTO-DETECT
        </p>
        <div className="pt-2 flex items-center gap-1.5 text-[10px] font-mono text-zinc-300">
          <Check size={12} className="text-emerald-400" />
          <span>No chat export required</span>
        </div>
      </div>
    </div>
  );
}

function ExtractSchematic() {
  return (
    <div className="w-full max-w-xl mx-auto flex flex-col gap-7">
      {/* Live waveform stream */}
      <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div className="flex items-center gap-3">
          <Mic size={15} className="text-amber-300 shrink-0" />
          <div>
            <p className="text-xs font-semibold text-white">Groq Whisper v3 Turbo</p>
            <p className="text-[10px] font-mono text-[#8E8E93]">VOICE NOTE · 0:14</p>
          </div>
        </div>

        <div className="flex items-end gap-[3px] h-9">
          {WAVE_HEIGHTS.map((h, i) => (
            <motion.span
              key={i}
              animate={{ scaleY: [0.35, 1, 0.45, 0.9, 0.35] }}
              transition={{
                duration: 1.5,
                delay: i * 0.06,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              style={{ height: `${Math.round(h * 0.46)}px`, transformOrigin: "bottom" }}
              className="w-[3px] rounded-full bg-gradient-to-t from-amber-500/40 to-amber-300"
            />
          ))}
        </div>

        <span className="hidden sm:inline text-[10px] font-mono text-amber-300 shrink-0">
          312ms
        </span>
      </div>

      {/* Three typed signal tracks */}
      <div className="divide-y divide-white/[0.08]">
        {[
          {
            label: "TASK",
            meta: "96%",
            text: "Confirm 50 boxes & send GST invoice today",
            color: "bg-amber-400",
            textColor: "text-amber-300",
          },
          {
            label: "MEMORY",
            meta: "LINKED",
            text: "Priya orders 50 boxes every Tuesday AM",
            color: "bg-indigo-400",
            textColor: "text-indigo-300",
          },
          {
            label: "DRAFT",
            meta: "READY",
            text: "Confirmed for Tuesday — invoice in 15 mins.",
            color: "bg-emerald-400",
            textColor: "text-emerald-400",
          },
        ].map((track, idx) => (
          <motion.div
            key={track.label}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.3, delay: idx * 0.1 }}
            className="relative pl-4 py-3.5 flex items-center justify-between gap-4"
          >
            <span className={`absolute left-0 inset-y-2 w-[2px] ${track.color}`} />
            <div className="min-w-0">
              <span className={`text-[10px] font-mono uppercase tracking-[0.18em] ${track.textColor}`}>
                {track.label}
              </span>
              <p className="text-sm text-zinc-100 truncate">{track.text}</p>
            </div>
            <span className={`text-[10px] font-mono font-semibold shrink-0 ${track.textColor}`}>
              {track.meta}
            </span>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function SealSchematic() {
  return (
    <div className="w-full max-w-xl mx-auto space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 sm:gap-4 items-center">
        {/* Plaintext */}
        <div className="space-y-1.5 border-l-2 border-zinc-500 pl-3.5 py-1">
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#8E8E93]">
            Plaintext
          </span>
          <p className="text-xs text-zinc-200 leading-relaxed">
            &ldquo;Send seed deck to Riya by Fri 3pm.&rdquo;
          </p>
        </div>

        {/* Cipher transform */}
        <div className="relative flex flex-col items-center gap-2 py-2">
          <div className="w-full h-px bg-gradient-to-r from-zinc-500/40 via-emerald-400 to-emerald-400/40 relative overflow-hidden">
            <motion.span
              animate={{ x: ["-100%", "200%"] }}
              transition={{ duration: 1.8, repeat: Infinity, ease: "linear" }}
              className="absolute inset-y-0 w-1/3 bg-white"
            />
          </div>
          <div className="inline-flex items-center gap-1.5 text-[10px] font-mono text-emerald-400">
            <Lock size={11} />
            <span>AES-256-GCM</span>
          </div>
          <p className="text-[10px] font-mono text-zinc-500 tracking-wider truncate max-w-full">
            8f4a:c2e1:b7d0:3f9e
          </p>
        </div>

        {/* Device IndexedDB */}
        <div className="space-y-1.5 border-l-2 border-emerald-400 pl-3.5 py-1">
          <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-[0.18em] text-emerald-400">
            <ShieldCheck size={11} /> Browser Vault
          </span>
          <p className="text-xs font-semibold text-white">Saved in IndexedDB</p>
          <p className="text-[10px] font-mono text-[#8E8E93]">RSA-OAEP sealed</p>
        </div>
      </div>

      {/* Server Relay Wipe Meter */}
      <div className="pt-5 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-medium text-white">Server Relay Buffer</p>
          <p className="text-[11px] font-mono text-[#8E8E93]">
            Purged immediately after browser sync completes
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <div className="w-24 h-1.5 rounded-full bg-white/10 overflow-hidden">
            <motion.div
              initial={{ width: "100%" }}
              animate={{ width: ["100%", "0%", "0%"] }}
              transition={{ duration: 2.8, repeat: Infinity, times: [0, 0.55, 1], ease: "easeInOut" }}
              className="h-full bg-emerald-400"
            />
          </div>
          <span className="text-xs font-mono font-semibold text-emerald-400">
            0 BYTES
          </span>
        </div>
      </div>
    </div>
  );
}

function ApproveSchematic() {
  const [tone, setTone] = useState<"Direct" | "Warm">("Direct");

  const copyText =
    tone === "Direct"
      ? "On it — sending the traction slide + 2-min Loom before Fri 3pm."
      : "Hey! Wrapping up the traction slide now — I'll send Riya the deck and a quick 2-min Loom before 3pm Friday.";

  return (
    <div className="w-full max-w-xl mx-auto space-y-6">
      <div className="flex items-center justify-between border-b border-white/10 pb-4 gap-4">
        <div className="flex items-center gap-2.5">
          <Sparkles size={14} className="text-indigo-300" />
          <span className="text-xs font-mono uppercase tracking-[0.16em] text-indigo-300">
            LoRA Style Profile
          </span>
        </div>

        <div className="flex items-center gap-4 text-xs font-mono">
          {(["Direct", "Warm"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setTone(mode)}
              className={`pb-0.5 transition-colors border-b ${
                tone === mode
                  ? "text-white border-indigo-400"
                  : "text-[#8E8E93] border-transparent hover:text-zinc-200"
              }`}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={tone}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.2 }}
          className="pl-4 border-l-2 border-indigo-400 space-y-2 py-1"
        >
          <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#8E8E93]">
            Draft Reply · Matches your voice ({tone})
          </span>
          <p className="text-base text-white leading-relaxed">
            &ldquo;{copyText}&rdquo;
          </p>
        </motion.div>
      </AnimatePresence>

      <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
        <span className="text-[11px] font-mono text-[#8E8E93]">
          0 auto-sends without approval
        </span>
        <div className="flex items-center gap-4 text-xs font-medium">
          <span className="text-[#8E8E93]">Edit tone</span>
          <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
            <Check size={13} strokeWidth={2.5} /> Ready to approve
          </span>
        </div>
      </div>
    </div>
  );
}

export default function HowItWorksFlow() {
  const sectionRef = useRef<HTMLElement>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      const raf = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(raf);
    }
    const observer = new IntersectionObserver(
      (entries) => setVisible(entries.some((entry) => entry.isIntersecting)),
      { threshold: 0.2 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || paused) return;
    const id = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % STEPS.length);
    }, 5000);
    return () => clearInterval(id);
  }, [visible, paused]);

  const active = STEPS[activeIdx];

  const selectStep = (idx: number) => {
    setActiveIdx(idx);
    setPaused(true);
  };

  return (
    <section
      ref={sectionRef}
      id="how-it-works"
      className="relative w-full bg-[#070708] border-t border-white/[0.08] overflow-hidden"
    >
      <SectionTransition fadeOut>
      {/* Top Full-Bleed Header Band */}
      <div className="w-full border-b border-white/[0.08]">
        <motion.div
          initial={{ opacity: 0, y: 16, filter: "blur(4px)" }}
          whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          viewport={{ once: true, amount: 0.18 }}
          transition={{ duration: 0.55, ease: EASE_CINEMATIC }}
          className="max-w-[1400px] mx-auto px-6 lg:px-10 py-10 lg:py-12 flex flex-col lg:flex-row lg:items-end justify-between gap-6"
        >
          <div className="space-y-2.5 max-w-2xl">
            <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#8E8E93]">
              05 / How It Works
            </p>
            <h2 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-semibold tracking-tight leading-[1.06] text-white">
              Four steps from noise to local memory.
            </h2>
          </div>

          <div className="space-y-2 lg:text-right max-w-md">
            <p className="text-sm text-[#94A3B8] leading-relaxed">
              Your messages pass through an ephemeral pipeline and settle strictly
              inside your browser.
            </p>
            <p className="text-[11px] font-mono text-zinc-400 tracking-wide">
              <span className="text-white">&lt; 400ms</span> extraction
              <span className="mx-2 text-white/25">/</span>
              <span className="text-emerald-400">0B</span> server history
              <span className="mx-2 text-white/25">/</span>
              <span className="text-white">1-click</span> setup
            </p>
          </div>
        </motion.div>
      </div>

      {/* Interactive Split Showcase */}
      <div className="max-w-[1400px] mx-auto grid grid-cols-1 lg:grid-cols-12 lg:divide-x divide-white/[0.08]">
        {/* Left: 4 Interactive Step Rows */}
        <div className="lg:col-span-5 divide-y divide-white/[0.08] border-b lg:border-b-0 border-white/[0.08]">
          {STEPS.map((step, idx) => {
            const isActive = idx === activeIdx;
            return (
              <motion.button
                key={step.id}
                type="button"
                initial={{ opacity: 0, x: -12 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, amount: 0.18 }}
                transition={{
                  duration: 0.45,
                  delay: idx * 0.06,
                  ease: EASE_CINEMATIC,
                }}
                onClick={() => selectStep(idx)}
                onMouseEnter={() => selectStep(idx)}
                className={`relative w-full text-left px-6 lg:px-10 py-6 lg:py-7 transition-colors flex flex-col gap-2 ${
                  isActive ? "bg-white/[0.03]" : "hover:bg-white/[0.015]"
                }`}
              >
                {isActive && (
                  <motion.div
                    layoutId="howStepActiveBar"
                    transition={{ duration: 0.28, ease: EASE_CINEMATIC }}
                    className={`absolute left-0 inset-y-0 w-[2.5px] ${step.accentBar}`}
                  />
                )}

                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <span
                      className={`text-xs font-mono font-semibold ${
                        isActive ? step.accentText : "text-zinc-500"
                      }`}
                    >
                      {step.num}
                    </span>
                    <span
                      className={`text-base lg:text-lg font-semibold tracking-tight transition-colors ${
                        isActive ? "text-white" : "text-zinc-300"
                      }`}
                    >
                      {step.title}
                    </span>
                  </div>
                  <span
                    className={`text-[10px] font-mono uppercase tracking-[0.14em] shrink-0 ${
                      isActive ? step.accentText : "text-zinc-500"
                    }`}
                  >
                    {step.tag}
                  </span>
                </div>

                <p className="pl-7 text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
                  {step.summary}
                </p>

                {/* Auto-advance bottom hairline */}
                {isActive && visible && !paused && (
                  <motion.span
                    key={`progress-${step.id}`}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: 5, ease: "linear" }}
                    style={{ transformOrigin: "left" }}
                    className={`absolute bottom-0 inset-x-0 h-[1px] opacity-60 ${step.accentBar}`}
                  />
                )}
              </motion.button>
            );
          })}
        </div>

        {/* Right: Live Animated System Schematic */}
        <div className="lg:col-span-7 relative min-h-[380px] lg:min-h-[440px] flex flex-col justify-between overflow-hidden bg-[#090B10]">
          {/* Radial-masked hairline coordinate grid */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                "linear-gradient(to right, rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.035) 1px, transparent 1px)",
              backgroundSize: "32px 32px",
              maskImage:
                "radial-gradient(ellipse 85% 85% at 50% 50%, black 45%, transparent 100%)",
              WebkitMaskImage:
                "radial-gradient(ellipse 85% 85% at 50% 50%, black 45%, transparent 100%)",
            }}
          />

          {/* Top schematic telemetry bar */}
          <div className="relative z-10 px-6 lg:px-10 h-12 flex items-center justify-between border-b border-white/[0.08] text-[10px] font-mono uppercase tracking-[0.18em]">
            <AnimatePresence mode="wait">
              <motion.span
                key={`stage-${active.num}`}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.22, ease: EASE_CINEMATIC }}
                className="text-[#8E8E93]"
              >
                Pipeline Stage {active.num} / 04
              </motion.span>
            </AnimatePresence>
            <AnimatePresence mode="wait">
              <motion.span
                key={`state-${active.id}`}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.22, ease: EASE_CINEMATIC }}
                className={`inline-flex items-center gap-2 ${active.accentText}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full animate-pulse ${active.accentBar}`} />
                {active.stateLabel}
              </motion.span>
            </AnimatePresence>
          </div>

          {/* Center live kinetic visualization */}
          <div className="relative z-10 flex-1 flex items-center justify-center px-6 lg:px-12 py-10">
            <AnimatePresence mode="wait">
              <motion.div
                key={active.id}
                initial={{ opacity: 0, y: 14, scale: 0.985, filter: "blur(5px)" }}
                animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: -12, scale: 0.985, filter: "blur(5px)" }}
                transition={{ duration: 0.38, ease: EASE_CINEMATIC }}
                className="w-full"
              >
                {active.id === "connect" && <ConnectSchematic />}
                {active.id === "extract" && <ExtractSchematic />}
                {active.id === "seal" && <SealSchematic />}
                {active.id === "approve" && <ApproveSchematic />}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Bottom factual spec bar */}
          <div className="relative z-10 px-6 lg:px-10 py-3.5 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#8E8E93]">
            <AnimatePresence mode="wait">
              <motion.span
                key={`spec-${active.id}`}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.22, ease: EASE_CINEMATIC }}
              >
                {active.spec}
              </motion.span>
            </AnimatePresence>
            <span className="text-zinc-500">
              {paused ? "Manual inspection" : "Auto-playing"}
            </span>
          </div>
        </div>
      </div>
      </SectionTransition>
    </section>
  );
}
