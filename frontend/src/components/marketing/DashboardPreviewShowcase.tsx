"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Brain,
  Check,
  CheckSquare,
  Clock,
  Lock,
  RotateCcw,
  Send,
  Sparkles,
} from "lucide-react";

const INITIAL_TASKS = [
  {
    id: 1,
    title: "Submit CS-401 ML Report with ablation tables",
    source: "Telegram · CS-401 Group",
    due: "Thu 11:59 PM",
    priority: "High" as const,
    confidence: 96,
    done: false,
  },
  {
    id: 2,
    title: "Send revised GST invoice to Priya",
    source: "WhatsApp · Voice Note",
    due: "Today 6:00 PM",
    priority: "High" as const,
    confidence: 97,
    done: false,
  },
  {
    id: 3,
    title: "Record 2-min Loom demo for Riya",
    source: "Telegram · Co-founders",
    due: "Fri 3:00 PM",
    priority: "Medium" as const,
    confidence: 94,
    done: true,
  },
  {
    id: 4,
    title: "Confirm venue booking for Startup Club Demo Day",
    source: "Telegram · Club Leads",
    due: "Mon 10:00 AM",
    priority: "Medium" as const,
    confidence: 88,
    done: false,
  },
];

const MEMORY_LINKS = [
  {
    id: "m1",
    category: "Preferences",
    person: "Riya",
    role: "Seed Investor",
    fact: "Prefers 2-min Loom videos over live calls",
    source: "Telegram",
    confidence: 92,
  },
  {
    id: "m2",
    category: "Deadlines",
    person: "Prof. Sharma",
    role: "CS-401 Instructor",
    fact: "ML Report deadline Thu 11:59 PM · zero late submissions",
    source: "Telegram",
    confidence: 96,
  },
  {
    id: "m3",
    category: "People",
    person: "Priya",
    role: "Wholesale Client",
    fact: "Orders 50 boxes every Tuesday morning · needs GST invoice",
    source: "WhatsApp",
    confidence: 95,
  },
  {
    id: "m4",
    category: "Preferences",
    person: "Aarav",
    role: "Co-founder",
    fact: "Reviews product roadmap updates async on Sunday nights",
    source: "Telegram",
    confidence: 89,
  },
  {
    id: "m5",
    category: "Deadlines",
    person: "Demo Day Team",
    role: "Startup Club",
    fact: "Final pitch deck lock-in Monday 10:00 AM",
    source: "Telegram",
    confidence: 91,
  },
  {
    id: "m6",
    category: "People",
    person: "Dev",
    role: "Design Freelancer",
    fact: "Shares Figma handoffs in Telegram; prefers voice feedback",
    source: "WhatsApp",
    confidence: 87,
  },
];

const INITIAL_DRAFTS = [
  {
    id: 1,
    channel: "Telegram",
    sender: "Aarav · Co-founders",
    inbound: "Can you share the updated seed deck with Riya before Fri 3pm?",
    draft:
      "On it! Polishing slide 8 now — will record a quick 2-min Loom and drop the link to Riya before 3pm Fri.",
  },
  {
    id: 2,
    channel: "WhatsApp",
    sender: "Priya · Wholesale Client",
    inbound: "Please confirm 50 boxes for Tuesday morning and share the revised GST invoice today.",
    draft:
      "Hi Priya! Confirmed 50 boxes for Tuesday morning — sending over the revised GST invoice within 15 minutes.",
  },
];

export default function DashboardPreviewShowcase() {
  const [tab, setTab] = useState<"tasks" | "memory" | "drafts">("tasks");
  const [tasks, setTasks] = useState(INITIAL_TASKS);
  const [memFilter, setMemFilter] = useState<string>("All");
  const [drafts, setDrafts] = useState(INITIAL_DRAFTS);
  const [approvingId, setApprovingId] = useState<number | null>(null);

  const toggleTask = (id: number) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
  };

  const handleApproveDraft = (id: number) => {
    setApprovingId(id);
    setTimeout(() => {
      setDrafts((prev) => prev.filter((d) => d.id !== id));
      setApprovingId(null);
    }, 550);
  };

  const completedCount = tasks.filter((t) => t.done).length;
  const pct = Math.round((completedCount / tasks.length) * 100);
  const filteredMemories =
    memFilter === "All"
      ? MEMORY_LINKS
      : MEMORY_LINKS.filter((m) => m.category === memFilter);

  return (
    <section id="workspace" className="py-16 lg:py-20">
      <div className="max-w-6xl mx-auto px-6 space-y-8">
        {/* Header + Segmented Tab Control */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className="flex flex-col md:flex-row md:items-end justify-between gap-5"
        >
          <div className="space-y-2">
            <p className="text-xs font-mono uppercase tracking-[0.2em] text-indigo-400">
              Interactive Workspace
            </p>
            <h2 className="text-3xl lg:text-4xl font-semibold tracking-tight text-white">
              Try the dashboard right here.
            </h2>
          </div>

          <div className="inline-flex p-1 rounded-xl bg-[#111114] border border-white/10 gap-1 self-start md:self-auto">
            {[
              { id: "tasks", label: "Tasks Board", icon: CheckSquare },
              { id: "memory", label: "Memory Graph", icon: Brain },
              { id: "drafts", label: "LoRA Drafts", icon: Sparkles },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as typeof tab)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all ${
                  tab === item.id
                    ? "bg-indigo-500 text-white shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]"
                }`}
              >
                <item.icon size={13} />
                {item.label}
              </button>
            ))}
          </div>
        </motion.div>

        {/* Workspace Window */}
        <div className="rounded-2xl bg-[#111114] border border-white/10 overflow-hidden shadow-[0_20px_70px_rgba(0,0,0,0.6)]">
          {/* Top chrome */}
          <div className="px-5 py-3 bg-white/[0.02] border-b border-white/10 flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-zinc-700" />
              <span className="w-2.5 h-2.5 rounded-full bg-zinc-700" />
              <span className="w-2.5 h-2.5 rounded-full bg-zinc-700" />
              <span className="ml-2 text-xs font-mono text-zinc-400">
                app.twinlabs.ai / {tab}
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-0.5 rounded-full">
              <Lock size={10} /> Local Vault Active · 0B Server Storage
            </span>
          </div>

          <div className="p-5 lg:p-7 min-h-[340px]">
            <AnimatePresence mode="wait">
              {/* TAB 1: TASKS BOARD */}
              {tab === "tasks" && (
                <motion.div
                  key="tasks"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.25 }}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
                >
                  <div className="lg:col-span-8 space-y-2.5">
                    {tasks.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => toggleTask(t.id)}
                        className="w-full text-left group flex items-center gap-3.5 p-3.5 rounded-xl bg-zinc-950/75 hover:bg-white/[0.04] border border-white/10 hover:border-indigo-400/40 transition-all"
                      >
                        <div
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                            t.done
                              ? "bg-emerald-500 border-emerald-500 text-zinc-950"
                              : "border-zinc-600 bg-zinc-900 group-hover:border-indigo-400"
                          }`}
                        >
                          {t.done && <Check size={12} strokeWidth={3} />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p
                            className={`text-sm font-medium leading-snug ${
                              t.done ? "line-through text-zinc-500" : "text-zinc-100"
                            }`}
                          >
                            {t.title}
                          </p>
                          <p className="text-[11px] text-zinc-500 mt-0.5">{t.source}</p>
                        </div>
                        <div className="hidden sm:flex items-center gap-2 shrink-0">
                          <span className="inline-flex items-center gap-1 text-[11px] font-mono text-zinc-300 bg-white/[0.04] border border-white/10 px-2.5 py-1 rounded-lg">
                            <Clock size={11} className="text-indigo-400" />
                            {t.due}
                          </span>
                          <span
                            className={`text-[10px] font-mono uppercase px-2 py-1 rounded-lg border ${
                              t.priority === "High"
                                ? "bg-rose-500/15 text-rose-300 border-rose-500/30"
                                : "bg-amber-500/15 text-amber-300 border-amber-500/30"
                            }`}
                          >
                            {t.priority}
                          </span>
                          <span className="text-[11px] font-mono text-emerald-400 w-9 text-right">
                            {t.confidence}%
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>

                  {/* Live Completion Progress Panel */}
                  <div className="lg:col-span-4 rounded-xl bg-zinc-950 border border-white/10 p-5 space-y-5">
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-widest text-indigo-400">
                        Live Progress
                      </span>
                      <h3 className="text-base font-semibold text-white mt-1">
                        Click tasks to check them off
                      </h3>
                      <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
                        Extracted commitments sync directly from Telegram groups and
                        WhatsApp voice notes into your local encrypted board.
                      </p>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className="text-zinc-400">Completed</span>
                        <span className="text-emerald-400 font-semibold">
                          {completedCount}/{tasks.length} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
                        <motion.div
                          animate={{ width: `${pct}%` }}
                          transition={{ duration: 0.35, ease: "easeOut" }}
                          className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-400"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <div className="rounded-lg bg-white/[0.03] border border-white/10 p-3">
                        <p className="text-lg font-mono font-semibold text-white">
                          {tasks.length - completedCount}
                        </p>
                        <p className="text-[11px] text-zinc-500">Open tasks</p>
                      </div>
                      <div className="rounded-lg bg-white/[0.03] border border-white/10 p-3">
                        <p className="text-lg font-mono font-semibold text-emerald-400">
                          94%
                        </p>
                        <p className="text-[11px] text-zinc-500">Avg confidence</p>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* TAB 2: MEMORY GRAPH */}
              {tab === "memory" && (
                <motion.div
                  key="memory"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.25 }}
                  className="space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {["All", "People", "Deadlines", "Preferences"].map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setMemFilter(cat)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                            memFilter === cat
                              ? "bg-indigo-500/20 text-indigo-300 border border-indigo-400/40"
                              : "bg-white/[0.03] text-zinc-400 border border-white/10 hover:text-zinc-200"
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                    <span className="text-xs font-mono text-zinc-500">
                      {filteredMemories.length} linked memory nodes
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {filteredMemories.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-xl bg-zinc-950/80 border border-white/10 hover:border-indigo-400/40 p-4 space-y-3 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-violet-500/15 text-violet-300 border border-violet-500/25">
                            {m.category}
                          </span>
                          <span className="text-[10px] font-mono text-emerald-400">
                            {m.confidence}% · {m.source}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-xs font-semibold text-white">
                          <span>{m.person}</span>
                          <ArrowRight size={12} className="text-indigo-400 shrink-0" />
                          <span className="text-zinc-400 font-normal truncate">
                            {m.role}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-300 leading-relaxed">
                          {m.fact}
                        </p>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}

              {/* TAB 3: LORA DRAFTS */}
              {tab === "drafts" && (
                <motion.div
                  key="drafts"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.25 }}
                  className="space-y-4"
                >
                  {drafts.length === 0 ? (
                    <div className="py-16 text-center space-y-3">
                      <div className="w-11 h-11 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-400 flex items-center justify-center mx-auto">
                        <Check size={20} />
                      </div>
                      <p className="text-sm font-semibold text-white">
                        All pending drafts approved &amp; sent!
                      </p>
                      <p className="text-xs text-zinc-400">
                        Each approved reply was automatically added to your Style-RAG &amp;
                        LoRA dataset.
                      </p>
                      <button
                        type="button"
                        onClick={() => setDrafts(INITIAL_DRAFTS)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-xs font-semibold text-zinc-200 transition-colors"
                      >
                        <RotateCcw size={12} /> Reset Demo Drafts
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      <AnimatePresence>
                        {drafts.map((d) => {
                          const isApproving = approvingId === d.id;
                          return (
                            <motion.div
                              key={d.id}
                              layout
                              exit={{ opacity: 0, scale: 0.95 }}
                              transition={{ duration: 0.25 }}
                              className="rounded-xl bg-zinc-950/90 border border-white/10 p-5 flex flex-col justify-between gap-4"
                            >
                              <div className="space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-white">
                                    {d.sender}
                                  </span>
                                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-400/30">
                                    {d.channel}
                                  </span>
                                </div>
                                <p className="text-xs text-zinc-400 italic leading-relaxed">
                                  Incoming: &ldquo;{d.inbound}&rdquo;
                                </p>
                                <div className="p-3.5 rounded-xl bg-indigo-500/10 border border-indigo-400/25 text-xs font-medium text-zinc-100 leading-relaxed">
                                  &ldquo;{d.draft}&rdquo;
                                </div>
                              </div>

                              <div className="flex items-center justify-between pt-2 border-t border-white/10">
                                <span className="text-[11px] font-mono text-zinc-500">
                                  Style-RAG · Ready
                                </span>
                                <button
                                  type="button"
                                  disabled={isApproving}
                                  onClick={() => handleApproveDraft(d.id)}
                                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                                    isApproving
                                      ? "bg-emerald-500 text-zinc-950"
                                      : "bg-indigo-500 hover:bg-indigo-400 text-white"
                                  }`}
                                >
                                  {isApproving ? (
                                    <>
                                      <Check size={13} strokeWidth={3} /> Sent!
                                    </>
                                  ) : (
                                    <>
                                      <Send size={12} /> Approve &amp; Send
                                    </>
                                  )}
                                </button>
                              </div>
                            </motion.div>
                          );
                        })}
                      </AnimatePresence>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}
