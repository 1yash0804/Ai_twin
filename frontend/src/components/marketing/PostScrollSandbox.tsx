"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Check, Copy } from "lucide-react";
import SectionTransition from "@/components/animation/SectionTransition";

const EASE_CINEMATIC = [0.22, 1, 0.36, 1] as const;

const LEDGER_CONTAINER = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.065,
      delayChildren: 0.02,
    },
  },
  exit: {
    opacity: 0,
    transition: {
      staggerChildren: 0.04,
      staggerDirection: -1,
    },
  },
};

const LEDGER_ROW = {
  hidden: { opacity: 0, y: 12, filter: "blur(4px)" },
  visible: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { duration: 0.34, ease: EASE_CINEMATIC },
  },
  exit: {
    opacity: 0,
    y: -8,
    filter: "blur(4px)",
    transition: { duration: 0.22, ease: EASE_CINEMATIC },
  },
};

type Output = {
  task: string;
  due: string;
  confidence: string;
  memory: string;
  draft: string;
  channel: string;
  latencyMs: number;
};

const PRESETS: Record<string, { input: string; output: Output }> = {
  Founder: {
    input:
      "Send the updated seed deck to Riya before Friday 3pm. Also she prefers 2-min Loom demos over calls.",
    output: {
      task: "Send updated seed deck to Riya",
      due: "Fri 3:00 PM",
      confidence: "94%",
      memory: "Riya prefers 2-min Loom demos over calls.",
      draft:
        "On it — finishing the traction slide now, will send Riya the deck + a 2-min Loom before 3pm Fri.",
      channel: "WHATSAPP · FOUNDER DM",
      latencyMs: 312,
    },
  },
  Student: {
    input:
      "Prof. Sharma: Final CS-401 ML report due Thursday 11:59 PM with ablation tables, no late submissions.",
    output: {
      task: "Submit CS-401 ML report with ablation tables",
      due: "Thu 11:59 PM",
      confidence: "96%",
      memory: "Prof. Sharma enforces zero late submissions.",
      draft:
        "Got it, thanks! Running the final ablation table tonight so we submit before Thu 11:59 PM.",
      channel: "TELEGRAM · CS-401 GROUP",
      latencyMs: 286,
    },
  },
  "Voice Note": {
    input:
      "[Whisper 0:14] Hi Priya here, confirm 50 boxes for Tuesday morning delivery and send the revised GST invoice today.",
    output: {
      task: "Send revised GST invoice & confirm 50-box delivery",
      due: "Today · Tue AM",
      confidence: "97%",
      memory: "Priya orders 50 boxes for Tuesday morning delivery.",
      draft:
        "Hi Priya! Confirmed 50 boxes for Tuesday morning — sharing the revised GST invoice within 15 mins.",
      channel: "WHATSAPP · VOICE NOTE",
      latencyMs: 418,
    },
  },
};

const TRACE_STAGES = [
  { id: "ingest", label: "01 INGEST" },
  { id: "parse", label: "02 PARSE" },
  { id: "seal", label: "03 SEAL" },
  { id: "local", label: "04 INDEXEDDB" },
] as const;

function parseCustom(text: string): Output {
  const clean = text.trim();
  const timeMatch = clean.match(
    /\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{1,2}(:\d{2})?\s?(am|pm)|eod|tonight)\b/i
  );
  const due = timeMatch ? timeMatch[0] : "Flexible";
  const shortTask =
    clean.length > 72 ? `${clean.slice(0, 72).trim()}...` : clean;
  const shortMemory =
    clean.length > 84 ? `${clean.slice(0, 84).trim()}...` : clean;

  return {
    task: shortTask,
    due,
    confidence: timeMatch ? "92%" : "86%",
    memory: `Linked note: "${shortMemory}"`,
    draft: `Got it — I'll take care of this${
      timeMatch ? ` by ${timeMatch[0]}` : ""
    } and share an update shortly.`,
    channel: "LOCAL · CUSTOM INPUT",
    latencyMs: 294 + (clean.length % 90),
  };
}

export default function PostScrollSandbox() {
  const [activePreset, setActivePreset] = useState<string>("Founder");
  const [input, setInput] = useState<string>(PRESETS.Founder.input);
  const [output, setOutput] = useState<Output>(PRESETS.Founder.output);
  const [taskDone, setTaskDone] = useState(false);
  const [copied, setCopied] = useState(false);
  const [traceStep, setTraceStep] = useState<number>(3);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearTraceTimers = () => {
    timersRef.current.forEach((id) => clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => {
    return () => clearTraceTimers();
  }, []);

  const triggerTrace = () => {
    clearTraceTimers();
    setTraceStep(0);
    [1, 2, 3].forEach((stepIdx) => {
      const id = setTimeout(() => setTraceStep(stepIdx), stepIdx * 135);
      timersRef.current.push(id);
    });
  };

  const handlePreset = (key: string) => {
    setActivePreset(key);
    setInput(PRESETS[key].input);
    setOutput(PRESETS[key].output);
    setTaskDone(false);
    setCopied(false);
    triggerTrace();
  };

  const runExtraction = () => {
    if (!input.trim()) return;
    const match = Object.values(PRESETS).find(
      (p) => p.input.trim() === input.trim()
    );
    setOutput(match ? match.output : parseCustom(input));
    setTaskDone(false);
    setCopied(false);
    triggerTrace();
  };

  const handleExtract = (e: React.FormEvent) => {
    e.preventDefault();
    runExtraction();
  };

  const handleCopy = () => {
    navigator.clipboard?.writeText(output.draft).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <section
      id="sandbox"
      className="relative w-full bg-[#070708] border-t border-white/[0.08] overflow-hidden"
    >
      <SectionTransition fadeOut>
      {/* Subtle architectural top sheen */}
      <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[220px] rounded-full bg-emerald-500/[0.05] blur-[110px]" />

      {/* Full-bleed utility rail */}
      <div className="relative z-10 w-full border-b border-white/[0.08]">
        <div className="max-w-[1400px] mx-auto px-6 lg:px-10 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#8E8E93] truncate">
              04 / Live Sandbox
            </span>
            <span className="hidden sm:inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.16em] text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Local Engine
            </span>
          </div>

          <div
            role="tablist"
            aria-label="Sample message presets"
            className="flex items-center gap-5 lg:gap-7 h-full"
          >
            {Object.keys(PRESETS).map((key) => {
              const isActive = activePreset === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => handlePreset(key)}
                  className={`relative h-full inline-flex items-center text-xs font-medium whitespace-nowrap transition-colors ${
                    isActive
                      ? "text-white"
                      : "text-[#8E8E93] hover:text-zinc-200"
                  }`}
                >
                  {key}
                  {isActive && (
                    <motion.span
                      layoutId="sandboxPresetUnderline"
                      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute bottom-0 inset-x-0 h-[1.5px] bg-gradient-to-r from-emerald-400 to-white"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main full-bleed split-pane workbench */}
      <div className="relative z-10 max-w-[1400px] mx-auto grid grid-cols-1 lg:grid-cols-12 lg:divide-x divide-white/[0.08]">
        {/* Left: Input Composer & Live Trace */}
        <div className="lg:col-span-5 px-6 lg:px-10 py-10 lg:py-14 flex flex-col justify-between gap-8 border-b lg:border-b-0 border-white/[0.08]">
          <div className="space-y-6">
            <motion.div
              initial={{ opacity: 0, y: 16, filter: "blur(4px)" }}
              whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              viewport={{ once: true, amount: 0.18 }}
              transition={{ duration: 0.55, ease: EASE_CINEMATIC }}
              className="space-y-2.5"
            >
              <h2 className="text-3xl lg:text-[2.45rem] font-semibold tracking-tight leading-[1.06] text-white">
                Test any messy chat.
              </h2>
              <p className="text-sm text-[#94A3B8] leading-relaxed max-w-md">
                Paste a thread or voice transcript. Watch the local pipeline split
                it live.
              </p>
            </motion.div>

            <motion.form
              initial={{ opacity: 0, y: 16, filter: "blur(4px)" }}
              whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              viewport={{ once: true, amount: 0.18 }}
              transition={{ duration: 0.55, delay: 0.08, ease: EASE_CINEMATIC }}
              onSubmit={handleExtract}
              className="rounded-lg bg-[#0B0D12] border border-white/[0.1] focus-within:border-white/30 transition-colors overflow-hidden"
            >
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/[0.07] text-[10px] font-mono uppercase tracking-[0.18em] text-[#8E8E93]">
                <span>TG / WA Input</span>
                <span className="text-zinc-500">{output.channel}</span>
              </div>
              <textarea
                rows={3}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  setActivePreset("custom");
                }}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                    e.preventDefault();
                    runExtraction();
                  }
                }}
                placeholder="Paste any chaotic Telegram or WhatsApp message..."
                className="w-full resize-none bg-transparent px-4 py-3.5 text-sm text-white placeholder-[#71717A] leading-relaxed outline-none"
              />
              <div className="flex items-center justify-between px-4 py-2.5 border-t border-white/[0.07] bg-white/[0.015]">
                <span className="text-[10px] font-mono text-[#71717A]">
                  ⌘↵ to run
                </span>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white text-[#070708] text-xs font-semibold hover:bg-zinc-200 transition-colors"
                >
                  Extract <ArrowRight size={12} />
                </button>
              </div>
            </motion.form>
          </div>

          {/* Inline 4-stage live pipeline trace strip */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.18 }}
            transition={{ duration: 0.5, delay: 0.16, ease: EASE_CINEMATIC }}
            className="space-y-3 pt-4 border-t border-white/[0.08]"
          >
            <div className="flex items-center gap-2">
              {TRACE_STAGES.map((stage, idx) => {
                const isDone = traceStep > idx;
                const isCurrent = traceStep === idx;
                return (
                  <div
                    key={stage.id}
                    className="flex items-center gap-2 flex-1 min-w-0"
                  >
                    <span
                      className={`text-[10px] font-mono tracking-[0.1em] whitespace-nowrap transition-colors duration-200 ${
                        isCurrent
                          ? "text-emerald-400 font-semibold"
                          : isDone
                          ? "text-zinc-200"
                          : "text-zinc-600"
                      }`}
                    >
                      {stage.label}
                    </span>
                    {idx < TRACE_STAGES.length - 1 && (
                      <span className="relative h-px flex-1 bg-white/10 overflow-hidden">
                        <motion.span
                          initial={false}
                          animate={{ scaleX: isDone ? 1 : 0 }}
                          transition={{ duration: 0.22, ease: "easeOut" }}
                          className="absolute inset-0 origin-left bg-emerald-400/75"
                        />
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="text-[11px] font-mono text-[#8E8E93]">
              <span className="text-emerald-400">{output.latencyMs}ms</span>
              {" · "}0B Server Retained{" · "}RSA-2048 + AES-GCM
            </p>
          </motion.div>
        </div>

        {/* Right: Non-boxy Architectural Output Ledger */}
        <div className="lg:col-span-7 flex flex-col">
          <AnimatePresence mode="wait">
            <motion.div
              key={`${output.task}-${output.latencyMs}`}
              variants={LEDGER_CONTAINER}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="flex-1 flex flex-col divide-y divide-white/[0.08]"
            >
              {/* Row 01 — Task */}
              <motion.div
                variants={LEDGER_ROW}
                className="group relative flex-1 px-6 lg:px-10 py-8 lg:py-9 flex flex-col sm:flex-row sm:items-center justify-between gap-5 hover:bg-white/[0.02] transition-colors"
              >
                <span
                  aria-hidden="true"
                  className={`absolute left-0 inset-y-0 w-[2px] transition-colors ${
                    taskDone ? "bg-emerald-400" : "bg-amber-400"
                  }`}
                />
                <div className="flex items-start gap-4 min-w-0">
                  <button
                    type="button"
                    onClick={() => setTaskDone((prev) => !prev)}
                    aria-label={taskDone ? "Mark task incomplete" : "Mark task complete"}
                    className={`mt-1 w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-all ${
                      taskDone
                        ? "bg-emerald-500 border-emerald-500 text-[#070708]"
                        : "border-white/30 group-hover:border-amber-400"
                    }`}
                  >
                    {taskDone && <Check size={12} strokeWidth={3} />}
                  </button>
                  <div className="space-y-1.5 min-w-0">
                    <span className="block text-[10px] font-mono uppercase tracking-[0.2em] text-amber-300/90">
                      01 · Task
                    </span>
                    <button
                      type="button"
                      onClick={() => setTaskDone((prev) => !prev)}
                      className={`text-left text-lg lg:text-xl font-medium leading-snug tracking-tight transition-colors ${
                        taskDone
                          ? "line-through text-[#8E8E93]"
                          : "text-white"
                      }`}
                    >
                      {output.task}
                    </button>
                  </div>
                </div>
                <div className="pl-9 sm:pl-0 shrink-0 text-left sm:text-right space-y-1">
                  <span
                    className={`block text-xs font-mono font-semibold ${
                      taskDone ? "text-emerald-400" : "text-amber-300"
                    }`}
                  >
                    {taskDone ? "COMPLETED" : output.due}
                  </span>
                  <span className="block text-[10px] font-mono uppercase tracking-[0.14em] text-[#8E8E93]">
                    {output.confidence} confidence
                  </span>
                </div>
              </motion.div>

              {/* Row 02 — Memory */}
              <motion.div
                variants={LEDGER_ROW}
                className="relative flex-1 px-6 lg:px-10 py-8 lg:py-9 flex flex-col sm:flex-row sm:items-center justify-between gap-5 hover:bg-white/[0.02] transition-colors"
              >
                <span
                  aria-hidden="true"
                  className="absolute left-0 inset-y-0 w-[2px] bg-indigo-400"
                />
                <div className="pl-0 sm:pl-9 space-y-1.5 min-w-0">
                  <span className="block text-[10px] font-mono uppercase tracking-[0.2em] text-indigo-300/90">
                    02 · Memory
                  </span>
                  <p className="text-lg lg:text-xl font-medium leading-snug tracking-tight text-zinc-100">
                    {output.memory}
                  </p>
                </div>
                <div className="shrink-0 text-left sm:text-right space-y-1">
                  <span className="block text-xs font-mono font-semibold text-indigo-300">
                    LOCAL VAULT
                  </span>
                  <span className="block text-[10px] font-mono uppercase tracking-[0.14em] text-[#8E8E93]">
                    IndexedDB
                  </span>
                </div>
              </motion.div>

              {/* Row 03 — Draft Reply */}
              <motion.div
                variants={LEDGER_ROW}
                className="relative flex-1 px-6 lg:px-10 py-8 lg:py-9 flex flex-col sm:flex-row sm:items-center justify-between gap-5 hover:bg-white/[0.02] transition-colors"
              >
                <span
                  aria-hidden="true"
                  className="absolute left-0 inset-y-0 w-[2px] bg-emerald-400"
                />
                <div className="pl-0 sm:pl-9 space-y-2 min-w-0 max-w-xl">
                  <span className="block text-[10px] font-mono uppercase tracking-[0.2em] text-emerald-400/90">
                    03 · Draft Reply
                  </span>
                  <p className="text-sm lg:text-base text-zinc-200 leading-relaxed">
                    &ldquo;{output.draft}&rdquo;
                  </p>
                </div>
                <div className="shrink-0 flex sm:flex-col items-center sm:items-end gap-3 sm:gap-2">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                      copied
                        ? "bg-emerald-500 text-[#070708]"
                        : "bg-white text-[#070708] hover:bg-zinc-200"
                    }`}
                  >
                    {copied ? (
                      <>
                        Copied <Check size={12} strokeWidth={3} />
                      </>
                    ) : (
                      <>
                        <Copy size={12} /> Copy Reply
                      </>
                    )}
                  </button>
                  <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#8E8E93]">
                    Draft-and-approve
                  </span>
                </div>
              </motion.div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
      </SectionTransition>
    </section>
  );
}
