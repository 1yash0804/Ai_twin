"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Brain,
  CalendarClock,
  Check,
  Copy,
  Lock,
  Sparkles,
  Wand2,
} from "lucide-react";

type ExtractionResult = {
  task: {
    title: string;
    deadline: string;
    priority: "High" | "Medium";
    confidence: number;
  };
  memory: {
    tag: string;
    text: string;
  };
  draft: string;
  latency: string;
};

type Preset = {
  id: string;
  label: string;
  channel: string;
  input: string;
  result: ExtractionResult;
};

const PRESETS: Preset[] = [
  {
    id: "founder",
    label: "Founder Chat",
    channel: "Telegram · Co-founders",
    input:
      "Hey can you send the updated seed deck to Riya before Friday 3pm? Also she prefers 2-min Loom demos over live calls.",
    result: {
      task: {
        title: "Send updated seed deck to Riya",
        deadline: "Fri 3:00 PM",
        priority: "High",
        confidence: 94,
      },
      memory: {
        tag: "PREFERENCE",
        text: "Riya prefers 2-min Loom demos over live calls.",
      },
      draft:
        "On it! Finishing slide 8 now — will record a quick 2-min Loom and drop the deck to Riya before 3pm Fri.",
      latency: "284ms",
    },
  },
  {
    id: "college",
    label: "College Group",
    channel: "Telegram · CS-401",
    input:
      "Prof. Sharma: Final ML report is due Thursday 11:59 PM. Must include ablation tables, zero late submissions allowed.",
    result: {
      task: {
        title: "Submit CS-401 ML report with ablation tables",
        deadline: "Thu 11:59 PM",
        priority: "High",
        confidence: 96,
      },
      memory: {
        tag: "FACT",
        text: "Prof. Sharma enforces a strict zero-late-submission policy.",
      },
      draft:
        "Got it, thanks! Running the final ablation table tonight so we submit well before Thu 11:59 PM.",
      latency: "248ms",
    },
  },
  {
    id: "voice",
    label: "Voice Note",
    channel: "WhatsApp · 0:14 Audio",
    input:
      "[Whisper Transcript] Hi, Priya here — please confirm 50 boxes for Tuesday morning delivery and send the revised GST invoice today.",
    result: {
      task: {
        title: "Send revised GST invoice & confirm 50-box delivery",
        deadline: "Today · Tue AM",
        priority: "High",
        confidence: 97,
      },
      memory: {
        tag: "CLIENT",
        text: "Priya orders 50 wholesale boxes for Tuesday morning delivery.",
      },
      draft:
        "Hi Priya! Confirmed 50 boxes for Tuesday morning — sending over the revised GST invoice in the next 15 mins.",
      latency: "392ms",
    },
  },
];

function extractCustomMessage(text: string): ExtractionResult {
  const clean = text.trim();
  const timeMatch = clean.match(
    /\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{1,2}(:\d{2})?\s?(am|pm)|eod|tonight)\b/i
  );
  const deadline = timeMatch ? timeMatch[0] : "No deadline set";
  const shortTitle =
    clean.length > 62 ? clean.slice(0, 62).trim() + "..." : clean || "Follow up on message";

  return {
    task: {
      title: shortTitle,
      deadline,
      priority: timeMatch ? "High" : "Medium",
      confidence: timeMatch ? 92 : 84,
    },
    memory: {
      tag: "CONTEXT",
      text: `Captured from chat: "${clean.slice(0, 88)}${clean.length > 88 ? "..." : ""}"`,
    },
    draft: `Got it! I'll take care of this${timeMatch ? ` by ${timeMatch[0]}` : ""} and keep you posted.`,
    latency: "268ms",
  };
}

export function HeroMockup() {
  const [activeId, setActiveId] = useState<string>(PRESETS[0].id);
  const [inputText, setInputText] = useState<string>(PRESETS[0].input);
  const [result, setResult] = useState<ExtractionResult>(PRESETS[0].result);
  const [extracting, setExtracting] = useState(false);
  const [copied, setCopied] = useState(false);

  const runExtraction = (nextText: string, presetResult?: ExtractionResult) => {
    setExtracting(true);
    setCopied(false);
    setTimeout(() => {
      setResult(presetResult ?? extractCustomMessage(nextText));
      setExtracting(false);
    }, 340);
  };

  const handleSelectPreset = (preset: Preset) => {
    setActiveId(preset.id);
    setInputText(preset.input);
    runExtraction(preset.input, preset.result);
  };

  const handleExtractClick = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    const matched = PRESETS.find((p) => p.input.trim() === inputText.trim());
    runExtraction(inputText, matched?.result);
  };

  const handleCopyDraft = () => {
    navigator.clipboard?.writeText(result.draft).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div className="relative rounded-2xl p-[1px] overflow-hidden shadow-[0_0_50px_rgba(99,102,241,0.18)]">
      {/* Subtle animated border beam */}
      <div className="pointer-events-none absolute inset-[-100%] animate-[spin_9s_linear_infinite] bg-[conic-gradient(from_0deg,transparent_0deg,rgba(99,102,241,0.6)_60deg,rgba(16,185,129,0.45)_110deg,transparent_170deg)]" />

      <div className="relative rounded-[15px] bg-[#111114] border border-white/10 overflow-hidden">
        {/* macOS dark window header */}
        <div className="px-4 py-2.5 bg-white/[0.02] border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-zinc-700" />
            <span className="w-2.5 h-2.5 rounded-full bg-zinc-700" />
            <span className="w-2.5 h-2.5 rounded-full bg-zinc-700" />
          </div>
          <span className="text-[11px] font-mono text-zinc-400">
            chat-to-vault.simulator
          </span>
          <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 rounded-full">
            <Lock size={10} /> RSA-2048
          </span>
        </div>

        <div className="p-4 space-y-3">
          {/* Preset tabs */}
          <div className="flex items-center gap-1.5">
            {PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset)}
                className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  activeId === preset.id
                    ? "bg-indigo-500/20 text-indigo-300 border border-indigo-400/40"
                    : "bg-white/[0.03] text-zinc-400 border border-white/5 hover:text-zinc-200 hover:bg-white/[0.06]"
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Interactive editable input + Extract button */}
          <form onSubmit={handleExtractClick} className="space-y-2">
            <div className="relative rounded-xl bg-zinc-950/90 border border-white/10 focus-within:border-indigo-500/60 transition-colors p-2.5">
              <textarea
                rows={2}
                value={inputText}
                onChange={(e) => {
                  setInputText(e.target.value);
                  setActiveId("custom");
                }}
                placeholder="Type any messy chat message to test extraction..."
                className="w-full resize-none bg-transparent text-xs text-zinc-200 placeholder-zinc-500 outline-none leading-relaxed pr-20"
              />
              <button
                type="submit"
                disabled={extracting}
                className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-[11px] font-semibold transition-colors disabled:opacity-60"
              >
                <Wand2 size={12} />
                {extracting ? "Running..." : "Extract"}
              </button>
            </div>
          </form>

          {/* Mini Neural Core animated bar */}
          <div className="flex items-center gap-3 px-1">
            <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 shrink-0">
              Neural Core
            </span>
            <div className="relative h-1.5 flex-1 rounded-full bg-white/[0.06] overflow-hidden">
              <motion.div
                key={extracting ? "running" : "idle"}
                initial={{ x: "-100%" }}
                animate={extracting ? { x: "100%" } : { x: "0%" }}
                transition={
                  extracting
                    ? { duration: 0.35, ease: "easeInOut" }
                    : { duration: 0.4, ease: "easeOut" }
                }
                className={`h-full rounded-full ${
                  extracting
                    ? "w-1/2 bg-gradient-to-r from-transparent via-indigo-400 to-emerald-400"
                    : "w-full bg-gradient-to-r from-indigo-500/70 to-emerald-500/70"
                }`}
              />
            </div>
            <span className="text-[10px] font-mono text-emerald-400 shrink-0">
              {extracting ? "..." : result.latency}
            </span>
          </div>

          {/* 3 Structured Output Cards */}
          <AnimatePresence mode="wait">
            <motion.div
              key={`${result.task.title}-${result.latency}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
              className="space-y-2"
            >
              {/* 1. Task Card */}
              <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 flex items-start gap-3">
                <div className="w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-400/30 text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
                  <CalendarClock size={14} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-amber-400">
                      Task · {result.task.deadline}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/25">
                        {result.task.priority}
                      </span>
                      <span className="text-[10px] font-mono text-emerald-400">
                        {result.task.confidence}%
                      </span>
                    </div>
                  </div>
                  <p className="text-xs font-semibold text-white mt-1 leading-snug">
                    {result.task.title}
                  </p>
                </div>
              </div>

              {/* 2. Memory Card */}
              <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 flex items-start gap-3">
                <div className="w-7 h-7 rounded-lg bg-violet-500/15 border border-violet-400/30 text-violet-300 flex items-center justify-center shrink-0 mt-0.5">
                  <Brain size={14} />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-violet-300">
                    Memory · {result.memory.tag}
                  </span>
                  <p className="text-xs font-medium text-zinc-200 mt-0.5 leading-snug">
                    {result.memory.text}
                  </p>
                </div>
              </div>

              {/* 3. LoRA Draft Reply Card with working Copy button */}
              <div className="rounded-xl bg-indigo-500/[0.08] border border-indigo-400/30 p-3 flex items-start gap-3">
                <div className="w-7 h-7 rounded-lg bg-indigo-500/20 border border-indigo-400/40 text-indigo-300 flex items-center justify-center shrink-0 mt-0.5">
                  <Sparkles size={14} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-indigo-300">
                      LoRA Draft Reply
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyDraft}
                      className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/10 transition-colors"
                    >
                      {copied ? (
                        <>
                          <Check size={10} className="text-emerald-400" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy size={10} /> Copy
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-xs font-medium text-zinc-100 mt-1 leading-snug">
                    &ldquo;{result.draft}&rdquo;
                  </p>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
