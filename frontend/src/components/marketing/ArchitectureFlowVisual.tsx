"use client";

import { motion } from "framer-motion";
import {
  Brain,
  CheckSquare,
  Cpu,
  Lock,
  MessageCircle,
  Mic,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

const INPUT_NODES = [
  {
    icon: Send,
    title: "Telegram Groups",
    sub: "Classes, founders, teams",
    badge: "30+ chats",
    color: "text-sky-400 bg-sky-500/15 border-sky-400/30",
  },
  {
    icon: MessageCircle,
    title: "WhatsApp Cloud",
    sub: "Clients, orders, DMs",
    badge: "E2E relay",
    color: "text-emerald-400 bg-emerald-500/15 border-emerald-400/30",
  },
  {
    icon: Mic,
    title: "Voice Notes",
    sub: "Groq Whisper v3 Turbo",
    badge: "< 500ms",
    color: "text-amber-400 bg-amber-500/15 border-amber-400/30",
  },
];

const OUTPUT_NODES = [
  {
    icon: CheckSquare,
    title: "Structured Tasks",
    sub: "Deadlines + confidence %",
    badge: "Auto-sorted",
    color: "text-amber-300 bg-amber-500/15 border-amber-400/30",
  },
  {
    icon: Brain,
    title: "Long-Term Memory",
    sub: "Facts, goals, preferences",
    badge: "Searchable",
    color: "text-violet-300 bg-violet-500/15 border-violet-400/30",
  },
  {
    icon: Sparkles,
    title: "LoRA Draft Replies",
    sub: "Approve in 1 click",
    badge: "Your voice",
    color: "text-indigo-300 bg-indigo-500/15 border-indigo-400/30",
  },
];

export default function ArchitectureFlowVisual() {
  return (
    <section className="relative py-20 bg-slate-950 text-white overflow-hidden border-b border-slate-800">
      {/* Subtle glowing background grid */}
      <div
        className="absolute inset-0 opacity-[0.14] pointer-events-none"
        style={{
          backgroundImage:
            "linear-gradient(rgba(129,140,248,0.28) 1px, transparent 1px), linear-gradient(90deg, rgba(129,140,248,0.28) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />
      <div className="absolute -top-32 left-1/4 w-[520px] h-[320px] bg-indigo-600/20 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute -bottom-32 right-1/4 w-[480px] h-[300px] bg-emerald-500/15 rounded-full blur-[120px] pointer-events-none" />

      <div className="max-w-6xl mx-auto px-6 lg:px-8 relative z-10 space-y-12">
        {/* Header row — balanced two-column so zero blank space */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
          <div className="lg:col-span-7 space-y-3">
            <span
              className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-emerald-400"
              style={{ fontFamily: "'JetBrains Mono', monospace" }}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Live Signal Architecture
            </span>
            <h2
              className="text-3xl lg:text-5xl text-white leading-[1.07] tracking-tight"
              style={{ fontFamily: "'DM Serif Display', serif" }}
            >
              From chaotic group chats to{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 via-sky-300 to-emerald-400">
                encrypted clarity.
              </span>
            </h2>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 flex items-center justify-between gap-4 backdrop-blur-sm">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-emerald-400 shrink-0">
                  <ShieldCheck size={20} />
                </div>
                <div>
                  <p className="text-xs font-bold text-white">Zero-Server-History Vault</p>
                  <p className="text-[11px] text-slate-400">
                    Sealed with RSA-2048 · Wiped from server on sync
                  </p>
                </div>
              </div>
              <span
                className="text-[10px] font-bold text-emerald-300 bg-emerald-500/15 px-2.5 py-1 rounded-full border border-emerald-400/25 shrink-0"
                style={{ fontFamily: "'JetBrains Mono', monospace" }}
              >
                0B stored
              </span>
            </div>
          </div>
        </div>

        {/* Interactive Flow Diagram */}
        <div className="grid grid-cols-1 lg:grid-cols-11 gap-5 items-center">
          {/* Left: Channels */}
          <div className="lg:col-span-3 space-y-3">
            {INPUT_NODES.map((node, i) => (
              <motion.div
                key={node.title}
                initial={{ opacity: 0, x: -20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.45, delay: i * 0.08 }}
                className="rounded-xl bg-white/[0.04] border border-white/10 hover:border-indigo-400/40 p-3.5 flex items-center gap-3 transition-colors"
              >
                <div className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${node.color}`}>
                  <node.icon size={16} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-white truncate">{node.title}</p>
                  <p className="text-[11px] text-slate-400 truncate">{node.sub}</p>
                </div>
                <span
                  className="text-[9px] font-bold uppercase text-slate-300 bg-white/5 px-2 py-0.5 rounded border border-white/10 shrink-0"
                  style={{ fontFamily: "'JetBrains Mono', monospace" }}
                >
                  {node.badge}
                </span>
              </motion.div>
            ))}
          </div>

          {/* Left SVG Animated Connectors */}
          <div className="hidden lg:flex lg:col-span-1 items-center justify-center">
            <svg viewBox="0 0 80 220" className="w-full h-52 overflow-visible">
              {[36, 110, 184].map((y, idx) => (
                <g key={y}>
                  <path
                    d={`M 0 ${y} C 40 ${y}, 40 110, 80 110`}
                    fill="none"
                    stroke="rgba(129,140,248,0.28)"
                    strokeWidth="2"
                    strokeDasharray="4 4"
                  />
                  <motion.circle
                    r="3.5"
                    fill={idx === 1 ? "#34d399" : "#818cf8"}
                    initial={{ offsetDistance: "0%" }}
                    animate={{ cx: [0, 40, 80], cy: [y, (y + 110) / 2, 110], opacity: [0, 1, 0] }}
                    transition={{
                      duration: 2.2,
                      delay: idx * 0.6,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                  />
                </g>
              ))}
            </svg>
          </div>

          {/* Center: AI Twin Neural Core + RSA Vault Seal */}
          <div className="lg:col-span-3">
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.55 }}
              className="relative rounded-2xl bg-gradient-to-b from-indigo-950/90 to-slate-900 border border-indigo-400/35 p-6 text-center shadow-2xl shadow-indigo-900/40 space-y-4"
            >
              <div className="relative mx-auto w-16 h-16 flex items-center justify-center">
                <motion.div
                  animate={{ scale: [1, 1.3, 1], opacity: [0.45, 0.08, 0.45] }}
                  transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
                  className="absolute inset-0 rounded-2xl bg-indigo-500/40"
                />
                <div className="relative w-14 h-14 rounded-2xl bg-indigo-600 border border-indigo-300/40 flex items-center justify-center shadow-lg shadow-indigo-600/40">
                  <Cpu size={26} className="text-white" />
                </div>
              </div>

              <div>
                <p
                  className="text-[10px] font-bold uppercase tracking-[0.2em] text-indigo-300"
                  style={{ fontFamily: "'JetBrains Mono', monospace" }}
                >
                  TwinLabs Neural Core
                </p>
                <h3 className="text-base font-extrabold text-white mt-1">
                  Extract · Score · Seal
                </h3>
              </div>

              {/* Mini live ciphertext visualizer */}
              <div className="rounded-xl bg-black/40 border border-white/10 p-3 text-left space-y-1.5">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="inline-flex items-center gap-1 font-bold text-emerald-400">
                    <Lock size={10} /> AES-256-GCM + RSA-OAEP
                  </span>
                  <span
                    className="text-slate-400"
                    style={{ fontFamily: "'JetBrains Mono', monospace" }}
                  >
                    312ms
                  </span>
                </div>
                <p
                  className="text-[10px] text-slate-400 truncate"
                  style={{ fontFamily: "'JetBrains Mono', monospace" }}
                >
                  enc: 8f4a9c2e1b7d...0a3f9e71
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="rounded-lg bg-white/5 border border-white/10 py-2">
                  <p
                    className="text-sm font-bold text-white"
                    style={{ fontFamily: "'JetBrains Mono', monospace" }}
                  >
                    94.2%
                  </p>
                  <p className="text-[9px] uppercase tracking-wider text-slate-400">
                    Precision
                  </p>
                </div>
                <div className="rounded-lg bg-white/5 border border-white/10 py-2">
                  <p
                    className="text-sm font-bold text-emerald-400"
                    style={{ fontFamily: "'JetBrains Mono', monospace" }}
                  >
                    Local
                  </p>
                  <p className="text-[9px] uppercase tracking-wider text-slate-400">
                    IndexedDB
                  </p>
                </div>
              </div>
            </motion.div>
          </div>

          {/* Right SVG Animated Connectors */}
          <div className="hidden lg:flex lg:col-span-1 items-center justify-center">
            <svg viewBox="0 0 80 220" className="w-full h-52 overflow-visible">
              {[36, 110, 184].map((y, idx) => (
                <g key={y}>
                  <path
                    d={`M 0 110 C 40 110, 40 ${y}, 80 ${y}`}
                    fill="none"
                    stroke="rgba(52,211,153,0.28)"
                    strokeWidth="2"
                    strokeDasharray="4 4"
                  />
                  <motion.circle
                    r="3.5"
                    fill={idx === 0 ? "#fbbf24" : idx === 1 ? "#c084fc" : "#818cf8"}
                    animate={{ cx: [0, 40, 80], cy: [110, (110 + y) / 2, y], opacity: [0, 1, 0] }}
                    transition={{
                      duration: 2.2,
                      delay: 0.3 + idx * 0.6,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                  />
                </g>
              ))}
            </svg>
          </div>

          {/* Right: Outputs */}
          <div className="lg:col-span-3 space-y-3">
            {OUTPUT_NODES.map((node, i) => (
              <motion.div
                key={node.title}
                initial={{ opacity: 0, x: 20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.45, delay: i * 0.08 }}
                className="rounded-xl bg-white/[0.04] border border-white/10 hover:border-emerald-400/40 p-3.5 flex items-center gap-3 transition-colors"
              >
                <div className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${node.color}`}>
                  <node.icon size={16} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-white truncate">{node.title}</p>
                  <p className="text-[11px] text-slate-400 truncate">{node.sub}</p>
                </div>
                <span
                  className="text-[9px] font-bold uppercase text-emerald-300 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-400/20 shrink-0"
                  style={{ fontFamily: "'JetBrains Mono', monospace" }}
                >
                  {node.badge}
                </span>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
