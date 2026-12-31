"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Brain,
  CheckCircle2,
  CheckSquare,
  Cpu,
  Lock,
  MessageCircle,
  Mic,
  Pause,
  Play,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { SpotlightCard } from "./SpotlightCard";

const WAVEFORM_BARS = [
  32, 58, 42, 76, 90, 52, 68, 95, 48, 62, 84, 44, 72, 88, 56, 40, 78, 64, 46, 36,
];

const LORA_TONES = {
  Casual: {
    badge: "Short · Relaxed",
    reply:
      "yo on it! finishing slide 8 rn, will drop the deck + quick 2-min loom before 3pm 👍",
  },
  Founder: {
    badge: "Crisp · Direct",
    reply:
      "On it — finalizing the traction slide now. I'll send Riya the updated deck + a 2-min Loom before 3:00 PM Friday.",
  },
  Client: {
    badge: "Warm · Polished",
    reply:
      "Thanks for the heads-up! I'll share the updated deck along with a concise 2-minute walkthrough video for Riya before 3 PM Friday.",
  },
} as const;

type ToneKey = keyof typeof LORA_TONES;

export default function Capabilities() {
  const [vaultState, setVaultState] = useState<"plaintext" | "sealing" | "wiped">(
    "plaintext"
  );
  const [playingVoice, setPlayingVoice] = useState(false);
  const [tone, setTone] = useState<ToneKey>("Founder");

  const handleSimulateVault = () => {
    if (vaultState === "wiped") {
      setVaultState("plaintext");
      return;
    }
    setVaultState("sealing");
    setTimeout(() => {
      setVaultState("wiped");
    }, 650);
  };

  return (
    <section id="features" className="py-16 lg:py-20">
      <div className="max-w-6xl mx-auto px-6 space-y-10">
        {/* Section Header */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className="flex flex-col md:flex-row md:items-end justify-between gap-4"
        >
          <div className="space-y-2 max-w-xl">
            <p className="text-xs font-mono uppercase tracking-[0.2em] text-indigo-400">
              Capabilities
            </p>
            <h2 className="text-3xl lg:text-4xl font-semibold tracking-tight text-white">
              Everything your chats drop, captured.
            </h2>
          </div>
          <p className="text-sm text-zinc-400 max-w-sm leading-relaxed">
            Built as a fast, local-first personal agent — interactive extraction,
            zero-knowledge sync, and replies that sound like you.
          </p>
        </motion.div>

        {/* Asymmetric 12-Column Bento Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Card 1 (col-span-7): Live Signal Pipeline */}
          <SpotlightCard id="pipeline" className="lg:col-span-7 p-6">
            <div className="flex flex-col justify-between h-full gap-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="text-[11px] font-mono uppercase tracking-wider text-indigo-400">
                    01 · Live Signal Pipeline
                  </span>
                  <h3 className="text-lg font-semibold tracking-tight text-white mt-1">
                    Multi-channel ingestion in under 400ms
                  </h3>
                </div>
                <span className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-indigo-500/15 border border-indigo-400/30 text-indigo-300 shrink-0">
                  Real-time
                </span>
              </div>

              {/* Animated SVG Beam Diagram */}
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_56px_auto_56px_1fr] items-center gap-3 py-2">
                {/* Left Input Nodes */}
                <div className="space-y-2.5">
                  {[
                    { icon: Send, label: "Telegram", cls: "text-sky-400 bg-sky-500/10 border-sky-400/25" },
                    { icon: MessageCircle, label: "WhatsApp", cls: "text-emerald-400 bg-emerald-500/10 border-emerald-400/25" },
                    { icon: Mic, label: "Voice Notes", cls: "text-amber-400 bg-amber-500/10 border-amber-400/25" },
                  ].map((n) => (
                    <div
                      key={n.label}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-zinc-950/80 border border-white/10"
                    >
                      <div className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 ${n.cls}`}>
                        <n.icon size={13} />
                      </div>
                      <span className="text-xs font-medium text-zinc-200 whitespace-nowrap">
                        {n.label}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Left Beams */}
                <svg
                  viewBox="0 0 56 140"
                  className="hidden sm:block w-14 h-36 overflow-visible"
                >
                  {[22, 70, 118].map((y, idx) => (
                    <g key={y}>
                      <path
                        d={`M 0 ${y} C 28 ${y}, 28 70, 56 70`}
                        fill="none"
                        stroke="rgba(255,255,255,0.1)"
                        strokeWidth="1.5"
                      />
                      <motion.path
                        d={`M 0 ${y} C 28 ${y}, 28 70, 56 70`}
                        fill="none"
                        stroke={idx === 1 ? "#10B981" : "#6366F1"}
                        strokeWidth="2"
                        strokeLinecap="round"
                        initial={{ pathLength: 0, opacity: 0.2 }}
                        animate={{ pathLength: [0, 1, 0], opacity: [0.2, 1, 0.2] }}
                        transition={{
                          duration: 2.2,
                          delay: idx * 0.45,
                          repeat: Infinity,
                          ease: "easeInOut",
                        }}
                      />
                    </g>
                  ))}
                </svg>

                {/* Center Neural Core */}
                <div className="mx-auto flex flex-col items-center justify-center gap-2 px-4 py-4 rounded-2xl bg-indigo-500/15 border border-indigo-400/40 shadow-[0_0_32px_rgba(99,102,241,0.3)]">
                  <Cpu size={22} className="text-indigo-300" />
                  <span className="text-[11px] font-mono font-semibold text-white whitespace-nowrap">
                    Neural Core
                  </span>
                </div>

                {/* Right Beams */}
                <svg
                  viewBox="0 0 56 140"
                  className="hidden sm:block w-14 h-36 overflow-visible"
                >
                  {[22, 70, 118].map((y, idx) => (
                    <g key={y}>
                      <path
                        d={`M 0 70 C 28 70, 28 ${y}, 56 ${y}`}
                        fill="none"
                        stroke="rgba(255,255,255,0.1)"
                        strokeWidth="1.5"
                      />
                      <motion.path
                        d={`M 0 70 C 28 70, 28 ${y}, 56 ${y}`}
                        fill="none"
                        stroke={idx === 0 ? "#F59E0B" : idx === 1 ? "#A78BFA" : "#10B981"}
                        strokeWidth="2"
                        strokeLinecap="round"
                        initial={{ pathLength: 0, opacity: 0.2 }}
                        animate={{ pathLength: [0, 1, 0], opacity: [0.2, 1, 0.2] }}
                        transition={{
                          duration: 2.2,
                          delay: 0.3 + idx * 0.45,
                          repeat: Infinity,
                          ease: "easeInOut",
                        }}
                      />
                    </g>
                  ))}
                </svg>

                {/* Right Output Nodes */}
                <div className="space-y-2.5">
                  {[
                    { icon: CheckSquare, label: "Tasks", cls: "text-amber-400 bg-amber-500/10 border-amber-400/25" },
                    { icon: Brain, label: "Memory", cls: "text-violet-400 bg-violet-500/10 border-violet-400/25" },
                    { icon: Sparkles, label: "Drafts", cls: "text-emerald-400 bg-emerald-500/10 border-emerald-400/25" },
                  ].map((n) => (
                    <div
                      key={n.label}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-zinc-950/80 border border-white/10"
                    >
                      <div className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 ${n.cls}`}>
                        <n.icon size={13} />
                      </div>
                      <span className="text-xs font-medium text-zinc-200 whitespace-nowrap">
                        {n.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </SpotlightCard>

          {/* Card 2 (col-span-5): Zero-Server-History Vault */}
          <SpotlightCard
            id="security"
            spotlightColor="rgba(16, 185, 129, 0.16)"
            className="lg:col-span-5 p-6"
          >
            <div className="flex flex-col justify-between h-full gap-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-mono uppercase tracking-wider text-emerald-400">
                    02 · Zero-Server-History Vault
                  </span>
                  <h3 className="text-lg font-semibold tracking-tight text-white mt-1">
                    RSA-2048 + AES-256-GCM
                  </h3>
                </div>
                <span
                  className={`text-[11px] font-mono px-2.5 py-1 rounded-full border shrink-0 transition-colors ${
                    vaultState === "wiped"
                      ? "bg-emerald-500/20 border-emerald-400/50 text-emerald-300"
                      : "bg-white/[0.04] border-white/10 text-zinc-400"
                  }`}
                >
                  Server Storage: {vaultState === "wiped" ? "0B" : "Relay"}
                </span>
              </div>

              {/* Ciphertext simulation box */}
              <div className="rounded-xl bg-zinc-950 border border-white/10 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="inline-flex items-center gap-1.5 text-zinc-400">
                    <Lock size={12} className="text-emerald-400" />
                    {vaultState === "plaintext"
                      ? "Incoming Extraction"
                      : vaultState === "sealing"
                      ? "Sealing AES-256-GCM..."
                      : "Synced to Local IndexedDB"}
                  </span>
                  {vaultState === "wiped" && (
                    <span className="inline-flex items-center gap-1 text-emerald-400">
                      <ShieldCheck size={12} /> Verified
                    </span>
                  )}
                </div>

                <AnimatePresence mode="wait">
                  <motion.p
                    key={vaultState}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.2 }}
                    className={`text-xs font-mono leading-relaxed break-all ${
                      vaultState === "plaintext"
                        ? "text-zinc-200"
                        : vaultState === "sealing"
                        ? "text-indigo-300"
                        : "text-emerald-400"
                    }`}
                  >
                    {vaultState === "plaintext" &&
                      '"Submit CS-401 ML Report with ablation tables — Thu 11:59 PM"'}
                    {vaultState === "sealing" &&
                      "enc: 8f4a9c2e1b7d0a3f9e71c44b912e6f08a1d3..."}
                    {vaultState === "wiped" &&
                      "✓ Decrypted on this device · Server relay row permanently deleted (0B)."}
                  </motion.p>
                </AnimatePresence>
              </div>

              <button
                type="button"
                onClick={handleSimulateVault}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-300 text-xs font-semibold transition-colors"
              >
                <RefreshCw
                  size={13}
                  className={vaultState === "sealing" ? "animate-spin" : ""}
                />
                {vaultState === "wiped"
                  ? "Reset Simulation"
                  : "Simulate Sync & Wipe"}
              </button>
            </div>
          </SpotlightCard>

          {/* Card 3 (col-span-5): Instant Voice Note Transcription */}
          <SpotlightCard className="lg:col-span-5 p-6">
            <div className="flex flex-col justify-between h-full gap-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-mono uppercase tracking-wider text-amber-400">
                    03 · Voice Note Transcription
                  </span>
                  <h3 className="text-lg font-semibold tracking-tight text-white mt-1">
                    Groq Whisper v3 Turbo
                  </h3>
                </div>
                <span className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/10 text-zinc-300 shrink-0">
                  &lt; 500ms
                </span>
              </div>

              {/* Playable Waveform */}
              <div className="rounded-xl bg-zinc-950 border border-white/10 p-3.5 space-y-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setPlayingVoice((p) => !p)}
                    className="w-9 h-9 rounded-full bg-indigo-500 hover:bg-indigo-400 text-white flex items-center justify-center shrink-0 transition-colors"
                    aria-label={playingVoice ? "Pause voice demo" : "Play voice demo"}
                  >
                    {playingVoice ? <Pause size={14} /> : <Play size={14} className="ml-0.5" />}
                  </button>
                  <div className="flex-1 flex items-center gap-1 h-9">
                    {WAVEFORM_BARS.map((height, idx) => (
                      <motion.span
                        key={idx}
                        animate={
                          playingVoice
                            ? {
                                height: [
                                  `${Math.max(20, height * 0.45)}%`,
                                  `${height}%`,
                                  `${Math.max(25, height * 0.55)}%`,
                                ],
                              }
                            : { height: `${height * 0.65}%` }
                        }
                        transition={{
                          duration: 0.7,
                          delay: idx * 0.04,
                          repeat: playingVoice ? Infinity : 0,
                          ease: "easeInOut",
                        }}
                        className={`flex-1 rounded-full ${
                          playingVoice ? "bg-indigo-400" : "bg-zinc-700"
                        }`}
                      />
                    ))}
                  </div>
                  <span className="text-[11px] font-mono text-zinc-400 shrink-0">
                    0:14
                  </span>
                </div>

                <p className="text-xs text-zinc-300 leading-relaxed">
                  &ldquo;Hi! Please confirm{" "}
                  <span
                    className={`px-1 rounded transition-colors ${
                      playingVoice
                        ? "bg-amber-500/25 text-amber-200 font-semibold"
                        : "text-zinc-200"
                    }`}
                  >
                    50 boxes for Tuesday morning
                  </span>{" "}
                  and share the{" "}
                  <span
                    className={`px-1 rounded transition-colors ${
                      playingVoice
                        ? "bg-emerald-500/25 text-emerald-200 font-semibold"
                        : "text-zinc-200"
                    }`}
                  >
                    revised GST invoice today
                  </span>
                  .&rdquo;
                </p>
              </div>
            </div>
          </SpotlightCard>

          {/* Card 4 (col-span-7): LoRA Replies in Your Exact Voice */}
          <SpotlightCard className="lg:col-span-7 p-6">
            <div className="flex flex-col justify-between h-full gap-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-mono uppercase tracking-wider text-violet-400">
                    04 · Style-RAG &amp; LoRA Personalization
                  </span>
                  <h3 className="text-lg font-semibold tracking-tight text-white mt-1">
                    Draft replies in your exact voice
                  </h3>
                </div>

                {/* Interactive Tone Switcher */}
                <div className="inline-flex p-1 rounded-xl bg-zinc-950 border border-white/10 gap-1">
                  {(Object.keys(LORA_TONES) as ToneKey[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTone(t)}
                      className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                        tone === t
                          ? "bg-indigo-500 text-white shadow-sm"
                          : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-zinc-950 border border-white/10 p-4 space-y-3">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="text-zinc-500">
                    Incoming: &ldquo;Can you send Riya the seed deck before Fri 3pm?&rdquo;
                  </span>
                  <span className="text-indigo-300 shrink-0 ml-2">
                    {LORA_TONES[tone].badge}
                  </span>
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={tone}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                    className="p-3.5 rounded-xl bg-indigo-500/10 border border-indigo-400/25 text-sm font-medium text-zinc-100 leading-relaxed"
                  >
                    &ldquo;{LORA_TONES[tone].reply}&rdquo;
                  </motion.div>
                </AnimatePresence>

                <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400 pt-0.5">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 size={12} className="text-emerald-400" />
                    Draft-and-Approve enabled by default
                  </span>
                  <span>ChatML JSONL export ready</span>
                </div>
              </div>
            </div>
          </SpotlightCard>
        </div>
      </div>
    </section>
  );
}
