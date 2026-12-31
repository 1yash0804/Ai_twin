"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { FadeUp } from "@/components/animation/MotionWrappers";
import {
  fetchMeStats,
  fetchMeMemories,
  fetchMeTasks,
  streamChatWithTwin,
  uploadDocument,
  type Memory,
  type Task,
} from "@/lib/api";
import { getToken } from "@/lib/auth";
import {
  getLocalMemories,
  getLocalTasks,
  rankLocalContext,
  syncVaultFromServer,
} from "@/lib/vault";
import {
  Brain,
  Zap,
  Sparkles,
  User,
  Bot,
  Send,
  Clock,
  Copy,
  Check,
  Trash2,
  FileUp,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

const NeuralTwinOrb3D = dynamic(
  () => import("@/components/three/NeuralTwinOrb3D"),
  {
    ssr: false,
    loading: () => (
      <div className="w-20 h-20 rounded-2xl bg-white/[0.04] animate-pulse" />
    ),
  }
);

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
};

function parseMemoryTag(text: string): { tag: string; body: string } {
  const match = text.match(/^\[([A-Z_]+)\]\s*([\s\S]+)/);
  if (match) return { tag: match[1].replace("_", " "), body: match[2] };
  return { tag: "MEMORY", body: text };
}

const TAG_COLORS: Record<string, string> = {
  GOAL: "bg-indigo-500/15 text-indigo-300 border-indigo-400/30",
  PREFERENCE: "bg-amber-500/15 text-amber-300 border-amber-400/30",
  COMMITMENT: "bg-rose-500/15 text-rose-300 border-rose-400/30",
  "PERSONAL FACT": "bg-emerald-500/15 text-emerald-300 border-emerald-400/30",
  MEMORY: "bg-sky-500/15 text-sky-300 border-sky-400/30",
};

const STARTER_PROMPTS = [
  "What tasks do I have pending this week?",
  "What do you know about my preferences?",
  "Summarize my recent commitments",
  "What should I focus on today?",
  "Draft a crisp status update for my team",
];

export default function TwinPage() {
  const router = useRouter();
  const token = getToken() ?? "";

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [memories, setMemories] = useState<Memory[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [stats, setStats] = useState({
    messages_responded: 0,
    tasks_extracted: 0,
    memories_created: 0,
  });
  const [loading, setLoading] = useState(true);
  const [username, setUsername] = useState("you");

  // Document ingestion state
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [docStatus, setDocStatus] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const allMemoriesRef = useRef<Memory[]>([]);
  const allTasksRef = useRef<Task[]>([]);

  useEffect(() => {
    if (!token) {
      router.replace("/login");
      return;
    }

    const stored = localStorage.getItem("username");
    if (stored) setUsername(stored);

    syncVaultFromServer(token)
      .catch(() => null)
      .then(() =>
        Promise.all([
          fetchMeStats(token),
          fetchMeMemories(token),
          fetchMeTasks(token),
          getLocalMemories(),
          getLocalTasks(),
        ])
      )
      .then(([s, m, t, localM, localT]) => {
        const allM = [...localM, ...m];
        const allT = [...localT, ...t];
        allMemoriesRef.current = allM;
        allTasksRef.current = allT;
        setStats({
          messages_responded: s.messages_responded,
          tasks_extracted: Math.max(s.tasks_extracted, allT.length),
          memories_created: Math.max(s.memories_created, allM.length),
        });
        setMemories(allM.slice(0, 8));
        setTasks(
          allT
            .filter(
              (item) =>
                item.status === "pending" || item.status === "needs_review"
            )
            .slice(0, 5)
        );
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [router, token]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async (text?: string) => {
    const query = (text ?? input).trim();
    if (!query || sending) return;

    const userMsg: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: query,
      timestamp: new Date(),
    };
    const assistantId = crypto.randomUUID();
    const placeholderMsg: Message = {
      id: assistantId,
      role: "assistant",
      content: "",
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMsg, placeholderMsg]);
    setInput("");
    setSending(true);

    try {
      const localContext = rankLocalContext(
        query,
        allTasksRef.current,
        allMemoriesRef.current,
        10
      );
      const res = await streamChatWithTwin(
        token,
        query,
        localContext.length ? localContext : undefined,
        (delta) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, content: m.content + delta } : m
            )
          );
        }
      );
      if (!res.fullText.trim()) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? { ...m, content: "No response generated. Please try again." }
              : m
          )
        );
      }
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                content:
                  err instanceof Error
                    ? err.message
                    : "Sorry, I ran into an issue. Try again in a moment.",
              }
            : m
        )
      );
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  };

  const handleCopyMsg = (msg: Message) => {
    navigator.clipboard?.writeText(msg.content).then(() => {
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId(null), 1800);
    });
  };

  const handleDocUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !token) return;
    setUploadingDoc(true);
    setDocStatus(null);
    try {
      const res = await uploadDocument(token, file);
      setDocStatus({
        type: "ok",
        text: `"${res.filename}" queued for vector brain indexing.`,
      });
    } catch (err) {
      setDocStatus({
        type: "err",
        text: err instanceof Error ? err.message : "Document upload failed",
      });
    } finally {
      setUploadingDoc(false);
      if (docInputRef.current) docInputRef.current.value = "";
    }
  };

  const pendingCount = tasks.length;
  const matchScore = Math.min(62 + Math.floor(memories.length * 2.5), 97);

  return (
    <div className="min-h-full p-6 lg:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <FadeUp>
          <div>
            <div className="flex items-center gap-2 mb-2">
              <div className="w-5 h-5 rounded-md bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center">
                <Brain size={11} className="text-indigo-400" />
              </div>
              <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-slate-400">
                Personal Intelligence Core
              </span>
            </div>
            <h1 className="text-3xl font-semibold tracking-tight text-white mb-1">
              Your Digital Twin
            </h1>
            <p className="text-sm text-slate-400 max-w-xl">
              Context-aware over your local vault tasks, long-term memories, style
              samples, and uploaded PDF/TXT documents.
            </p>
          </div>
        </FadeUp>

        <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-6">
          {/* Left: 3D Reactive Identity + Chat */}
          <div className="flex flex-col gap-4">
            {/* Twin Identity Banner with Live Reactive 3D Neural Orb */}
            <FadeUp delay={0.04}>
              <div className="rounded-2xl aurora-panel p-4 sm:p-5 flex items-center gap-4 sm:gap-5 relative overflow-hidden">
                <div className="h-[1px] absolute top-0 inset-x-0 bg-gradient-to-r from-transparent via-indigo-400/45 to-transparent" />

                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-[#06070A]/90 border border-white/10 shrink-0 overflow-hidden">
                  <NeuralTwinOrb3D
                    active={sending}
                    nodeCount={memories.length + tasks.length}
                    className="w-full h-full"
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <p className="text-base font-semibold text-white">
                      {username}&apos;s AI Twin
                    </p>
                    <span
                      className={`text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                        sending
                          ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/35"
                          : "bg-indigo-500/15 text-indigo-300 border-indigo-400/30"
                      }`}
                    >
                      {sending ? "synthesizing..." : "online"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Synced with {stats.memories_created} memories &amp;{" "}
                    {stats.tasks_extracted} extracted commitments.
                  </p>
                </div>

                <div className="text-right shrink-0 hidden sm:block">
                  <p className="text-2xl font-mono font-bold text-white">
                    {loading ? "—" : `${matchScore}%`}
                  </p>
                  <p className="text-[10px] font-mono text-emerald-400 uppercase tracking-wider">
                    style fidelity
                  </p>
                </div>
              </div>
            </FadeUp>

            {/* Chat Window */}
            <FadeUp delay={0.08}>
              <div
                className="rounded-2xl aurora-panel flex flex-col overflow-hidden"
                style={{ height: "510px" }}
              >
                {/* Chat Header */}
                <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between bg-[#06070A]/40">
                  <div className="flex items-center gap-2">
                    <Sparkles size={13} className="text-indigo-400" />
                    <span className="text-xs font-mono uppercase tracking-wider text-slate-300">
                      Encrypted Neural Session
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    {messages.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setMessages([])}
                        className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-400 hover:text-rose-400 transition-colors"
                      >
                        <Trash2 size={11} /> Clear
                      </button>
                    )}
                    <div className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      <span className="text-[10px] font-mono text-emerald-400 uppercase">
                        Groq Llama 3.1
                      </span>
                    </div>
                  </div>
                </div>

                {/* Messages */}
                <div className="flex-1 overflow-y-auto p-5 space-y-4">
                  {messages.length === 0 && (
                    <div className="flex flex-col items-center justify-center h-full gap-4 text-center">
                      <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center">
                        <Brain size={22} className="text-indigo-400" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-white mb-1">
                          Ask your twin anything
                        </p>
                        <p className="text-xs text-slate-400 max-w-sm">
                          Query deadlines across groups, recall client preferences,
                          or draft replies in your exact voice.
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2 justify-center mt-1 max-w-lg">
                        {STARTER_PROMPTS.map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => void sendMessage(p)}
                            className="text-xs font-medium px-3 py-1.5 rounded-xl bg-[#10131C] hover:bg-[#161B26] border border-white/10 hover:border-indigo-400/40 text-slate-300 hover:text-white transition-all"
                          >
                            {p}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <AnimatePresence initial={false}>
                    {messages.map((msg) => (
                      <motion.div
                        key={msg.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.2 }}
                        className={`flex gap-3 ${
                          msg.role === "user" ? "justify-end" : "justify-start"
                        }`}
                      >
                        {msg.role === "assistant" && (
                          <div className="w-7 h-7 rounded-lg bg-indigo-500/20 border border-indigo-400/35 flex items-center justify-center shrink-0 mt-0.5">
                            <Bot size={13} className="text-indigo-300" />
                          </div>
                        )}

                        <div
                          className={`group relative max-w-[80%] rounded-2xl px-4 py-3 ${
                            msg.role === "user"
                              ? "bg-white text-[#06070A] rounded-tr-sm"
                              : "bg-[#10131C] border border-white/10 text-slate-100 rounded-tl-sm"
                          }`}
                        >
                          <p className="text-sm leading-relaxed whitespace-pre-wrap">
                            {msg.content}
                          </p>
                          <div className="flex items-center justify-between gap-3 mt-1.5">
                            <p
                              className={`text-[10px] font-mono ${
                                msg.role === "user"
                                  ? "text-slate-500"
                                  : "text-slate-500"
                              }`}
                            >
                              {msg.timestamp.toLocaleTimeString("en-US", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </p>
                            {msg.role === "assistant" && (
                              <button
                                type="button"
                                onClick={() => handleCopyMsg(msg)}
                                className="opacity-70 hover:opacity-100 inline-flex items-center gap-1 text-[10px] font-mono text-slate-400 hover:text-white transition-opacity"
                              >
                                {copiedId === msg.id ? (
                                  <>
                                    <Check size={10} className="text-emerald-400" />{" "}
                                    Copied
                                  </>
                                ) : (
                                  <>
                                    <Copy size={10} /> Copy
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        </div>

                        {msg.role === "user" && (
                          <div className="w-7 h-7 rounded-lg bg-white/[0.08] border border-white/10 flex items-center justify-center shrink-0 mt-0.5">
                            <User size={13} className="text-slate-300" />
                          </div>
                        )}
                      </motion.div>
                    ))}
                  </AnimatePresence>

                  {sending && (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex gap-3 justify-start"
                    >
                      <div className="w-7 h-7 rounded-lg bg-emerald-500/20 border border-emerald-400/35 flex items-center justify-center shrink-0">
                        <Bot size={13} className="text-emerald-300" />
                      </div>
                      <div className="bg-[#10131C] border border-white/10 rounded-2xl rounded-tl-sm px-4 py-3">
                        <div className="flex gap-1.5 items-center h-4">
                          {[0, 1, 2].map((i) => (
                            <motion.div
                              key={i}
                              className="w-1.5 h-1.5 rounded-full bg-emerald-400"
                              animate={{ y: [0, -4, 0] }}
                              transition={{
                                duration: 0.6,
                                repeat: Infinity,
                                delay: i * 0.15,
                              }}
                            />
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  )}

                  <div ref={bottomRef} />
                </div>

                {/* Input Bar */}
                <div className="p-4 border-t border-white/10 bg-[#06070A]/50">
                  <div className="flex gap-3 items-end">
                    <textarea
                      ref={inputRef}
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder="Ask your twin anything..."
                      rows={1}
                      className="flex-1 resize-none rounded-xl px-4 py-3 text-sm outline-none border bg-[#0B0D13] border-white/10 focus:border-indigo-400/60 text-white placeholder-slate-500 max-h-32 overflow-y-auto transition-colors"
                      style={{ minHeight: "44px" }}
                    />
                    <motion.button
                      whileTap={{ scale: 0.96 }}
                      onClick={() => void sendMessage()}
                      disabled={!input.trim() || sending}
                      className="w-11 h-11 rounded-xl bg-white text-[#06070A] flex items-center justify-center hover:bg-slate-200 disabled:opacity-35 disabled:cursor-not-allowed transition-colors shrink-0"
                    >
                      <Send size={15} />
                    </motion.button>
                  </div>
                  <p className="text-[10px] font-mono text-slate-500 mt-2 text-center">
                    Enter to send · Shift+Enter for new line
                  </p>
                </div>
              </div>
            </FadeUp>
          </div>

          {/* Right Sidebar: PDF/TXT Knowledge Upload + Memories + Pending Tasks */}
          <div className="flex flex-col gap-4">
            {/* Document Upload Brain Card */}
            <FadeUp delay={0.08}>
              <div className="rounded-2xl aurora-panel p-5 space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileUp size={15} className="text-emerald-400" />
                    <span className="text-sm font-semibold text-white">
                      Feed Document Brain
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400">
                    PDF / TXT · 10MB
                  </span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Upload lecture notes, pitch decks, or client briefs to index them
                  into your twin&apos;s vector memory.
                </p>

                <button
                  type="button"
                  disabled={uploadingDoc}
                  onClick={() => docInputRef.current?.click()}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-xs font-semibold text-emerald-300 transition-colors disabled:opacity-50"
                >
                  <FileUp size={14} />
                  {uploadingDoc ? "Uploading & Queueing..." : "Upload PDF or TXT"}
                </button>
                <input
                  ref={docInputRef}
                  type="file"
                  accept=".pdf,.txt,application/pdf,text/plain"
                  onChange={handleDocUpload}
                  className="hidden"
                />

                {docStatus && (
                  <div
                    className={`flex items-start gap-2 text-xs rounded-xl p-2.5 border ${
                      docStatus.type === "ok"
                        ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
                        : "bg-rose-500/10 border-rose-500/25 text-rose-300"
                    }`}
                  >
                    {docStatus.type === "ok" ? (
                      <CheckCircle2 size={14} className="shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle size={14} className="shrink-0 mt-0.5" />
                    )}
                    <span>{docStatus.text}</span>
                  </div>
                )}
              </div>
            </FadeUp>

            {/* Active Memories */}
            <FadeUp delay={0.12}>
              <div className="rounded-2xl aurora-panel overflow-hidden">
                <div className="px-5 py-3.5 border-b border-white/10 flex items-center gap-2">
                  <Brain size={13} className="text-indigo-400" />
                  <span className="text-sm font-semibold text-white">
                    Active Context
                  </span>
                  <span className="ml-auto text-xs font-mono px-2 py-0.5 rounded-md bg-white/[0.06] text-slate-300">
                    {memories.length}
                  </span>
                </div>
                <div className="p-4 space-y-2.5 max-h-[250px] overflow-y-auto">
                  {loading &&
                    [...Array(3)].map((_, i) => (
                      <div
                        key={i}
                        className="h-12 bg-white/[0.04] rounded-xl animate-pulse"
                      />
                    ))}
                  {!loading && memories.length === 0 && (
                    <p className="text-xs text-slate-500 text-center py-6">
                      No memories yet — connect Telegram or WhatsApp to build context.
                    </p>
                  )}
                  {!loading &&
                    memories.map((m) => {
                      const { tag, body } = parseMemoryTag(m.text);
                      const tagStyle = TAG_COLORS[tag] ?? TAG_COLORS.MEMORY;
                      return (
                        <div
                          key={m.id}
                          className="flex flex-col gap-1.5 p-3 rounded-xl border border-white/[0.07] bg-white/[0.02]"
                        >
                          <span
                            className={`text-[9px] font-mono font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded border self-start ${tagStyle}`}
                          >
                            {tag}
                          </span>
                          <p className="text-xs text-slate-200 leading-snug">
                            {body}
                          </p>
                        </div>
                      );
                    })}
                </div>
              </div>
            </FadeUp>

            {/* Pending Tasks */}
            <FadeUp delay={0.16}>
              <div className="rounded-2xl aurora-panel overflow-hidden">
                <div className="px-5 py-3.5 border-b border-white/10 flex items-center gap-2">
                  <Zap size={13} className="text-amber-400" />
                  <span className="text-sm font-semibold text-white">
                    Open Commitments
                  </span>
                  <span className="ml-auto text-xs font-mono px-2 py-0.5 rounded-md bg-white/[0.06] text-slate-300">
                    {pendingCount}
                  </span>
                </div>
                <div className="p-4 space-y-2">
                  {loading &&
                    [...Array(3)].map((_, i) => (
                      <div
                        key={i}
                        className="h-10 bg-white/[0.04] rounded-xl animate-pulse"
                      />
                    ))}
                  {!loading && tasks.length === 0 && (
                    <p className="text-xs text-slate-500 text-center py-4">
                      No pending tasks
                    </p>
                  )}
                  {!loading &&
                    tasks.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center gap-3 p-3 rounded-xl border border-white/[0.07] bg-white/[0.02]"
                      >
                        <div className="w-1.5 h-1.5 rounded-full shrink-0 bg-amber-400" />
                        <p className="text-xs font-medium text-slate-200 leading-snug flex-1 truncate">
                          {t.title ?? t.description}
                        </p>
                        {t.due_date && (
                          <span className="text-[10px] font-mono text-amber-300 flex items-center gap-1 shrink-0">
                            <Clock size={9} />
                            {t.due_date}
                          </span>
                        )}
                      </div>
                    ))}
                </div>
              </div>
            </FadeUp>
          </div>
        </div>
      </div>
    </div>
  );
}
