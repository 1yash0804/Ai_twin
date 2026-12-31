"use client";

import { FadeUp } from "@/components/animation/MotionWrappers";
import {
  fetchMeProfile,
  fetchTelegramOverview,
  type TelegramOverviewResponse,
} from "@/lib/api";
import { getToken } from "@/lib/auth";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  Send,
  ArrowRight,
  CheckSquare,
  Brain,
  Zap,
  Clock,
  AlertCircle,
  Play,
  RefreshCw,
} from "lucide-react";
import { PersonalChatsHub } from "@/components/dashboard/PersonalChatsHub";
import { TelegramConnectButton } from "@/components/dashboard/TelegramConnectButton";
import { TelegramGroupPicker } from "@/components/dashboard/TelegramGroupPicker";
import { VideoModal } from "@/components/ui/VideoModal";

function formatTime(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const diff = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function parseRawPayload(raw: string): string {
  try {
    const parsed = JSON.parse(raw);
    return (
      parsed?.message?.text ||
      parsed?.text ||
      parsed?.message?.caption ||
      raw.slice(0, 120)
    );
  } catch {
    return raw.slice(0, 120);
  }
}

function parseMemoryText(text: string): { tag: string | null; body: string } {
  const match = text.match(/^\[([A-Z_]+)\]\s*([\s\S]+)/);
  if (match) return { tag: match[1].replace("_", " "), body: match[2] };
  return { tag: null, body: text };
}

const PRIORITY_STYLE = {
  high: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  medium: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  low: "bg-white/[0.06] text-slate-300 border-white/10",
};

const TAG_STYLE: Record<string, string> = {
  GOAL: "bg-indigo-500/15 text-indigo-300 border-indigo-400/30",
  PREFERENCE: "bg-amber-500/15 text-amber-300 border-amber-400/30",
  COMMITMENT: "bg-rose-500/15 text-rose-300 border-rose-400/30",
  "PERSONAL FACT": "bg-emerald-500/15 text-emerald-300 border-emerald-400/30",
};

function SkeletonCard() {
  return (
    <div className="rounded-xl border border-white/[0.08] p-4 space-y-3 animate-pulse">
      <div className="flex justify-between">
        <div className="h-3 w-20 bg-white/[0.06] rounded" />
        <div className="h-3 w-12 bg-white/[0.06] rounded" />
      </div>
      <div className="space-y-2">
        <div className="h-3.5 bg-white/[0.06] rounded w-full" />
        <div className="h-3.5 bg-white/[0.06] rounded w-3/4" />
      </div>
    </div>
  );
}

function PipelineColumn({
  icon,
  label,
  count,
  accent,
  loading,
  children,
  emptyText,
}: {
  icon: React.ReactNode;
  label: string;
  count: number;
  accent: string;
  loading: boolean;
  children: React.ReactNode;
  emptyText: string;
}) {
  return (
    <div className="flex flex-col rounded-2xl aurora-panel overflow-hidden">
      <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between bg-[#06070A]/40">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-7 h-7 rounded-lg flex items-center justify-center ${accent}`}
          >
            {icon}
          </div>
          <span className="text-sm font-semibold text-white">{label}</span>
        </div>
        <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-white/[0.06] text-slate-300">
          {count}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto max-h-[520px] p-4 space-y-3">
        {loading && [...Array(4)].map((_, i) => <SkeletonCard key={i} />)}
        {!loading && count === 0 && (
          <div className="flex flex-col items-center justify-center py-16 gap-2 text-center">
            <p className="text-xs text-slate-500">{emptyText}</p>
          </div>
        )}
        {!loading && children}
      </div>
    </div>
  );
}

export default function TelegramDashboardPage() {
  const router = useRouter();
  const [data, setData] = useState<TelegramOverviewResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [telegramConnected, setTelegramConnected] = useState(false);
  const [pollTrigger, setPollTrigger] = useState(0);
  const [guideOpen, setGuideOpen] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
      const token = getToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const [overview, profile] = await Promise.all([
          fetchTelegramOverview(token),
          fetchMeProfile(token).catch(() => null),
        ]);
        setData(overview);
        if (profile) {
          setTelegramConnected(profile.telegram_connected);
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load Telegram data"
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [router]
  );

  useEffect(() => {
    void load();
  }, [load]);

  const msgCount = data?.messages.length ?? 0;
  const taskCount = data?.tasks.length ?? 0;
  const memCount = data?.memories.length ?? 0;
  const yieldPct =
    msgCount > 0 ? Math.round(((taskCount + memCount) / msgCount) * 100) : 0;

  return (
    <div className="min-h-full p-6 lg:p-8 space-y-7">
      {/* Header */}
      <FadeUp>
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <div className="w-5 h-5 rounded-md bg-sky-500/15 border border-sky-400/30 flex items-center justify-center">
                <Send size={11} className="text-sky-400" />
              </div>
              <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-slate-400">
                Telegram &amp; WhatsApp
              </span>
            </div>
            <h1 className="text-3xl font-semibold tracking-tight text-white">
              Connections
            </h1>
            <p className="text-sm text-slate-400 mt-1 max-w-lg">
              Link a personal account to choose chats, or add a Telegram bot to a group.
            </p>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border border-emerald-400/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 transition-colors"
            >
              <Play size={12} className="fill-current" />
              36s Setup Guide
            </button>
            <button
              type="button"
              onClick={() => void load(true)}
              disabled={refreshing}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold aurora-card text-slate-300 hover:text-white disabled:opacity-50"
            >
              <RefreshCw
                size={13}
                className={refreshing ? "animate-spin" : ""}
              />
              Refresh
            </button>
          </div>
        </div>
      </FadeUp>

      {error && (
        <div className="flex items-center gap-2 text-xs text-rose-300 border border-rose-500/25 bg-rose-500/10 rounded-xl px-4 py-3">
          <AlertCircle size={14} />
          {error}
        </div>
      )}

      {/* Personal 1-on-1 Chats & Groups (WhatsApp QR + Telegram MTProto) */}
      <FadeUp delay={0.07}>
        <PersonalChatsHub
          token={getToken() ?? ""}
          onChanged={() => void load(true)}
        />
      </FadeUp>

      {/* 1-Click Telegram Group Picker */}
      <FadeUp delay={0.08}>
        <div className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div>
            <h2 className="font-semibold text-white">Telegram group bot</h2>
            <p className="text-sm text-slate-400">For shared groups without a personal login. Members can see the bot.</p>
          </div>
            <TelegramConnectButton
              token={getToken() ?? ""}
              onConnected={() => setTelegramConnected(true)}
              onGroupPickerOpened={() => setPollTrigger((n) => n + 1)}
            />
        </div>
        <TelegramGroupPicker
          token={getToken() ?? ""}
          telegramConnected={telegramConnected}
          pollTrigger={pollTrigger}
        />
      </FadeUp>

      <h2 className="font-semibold text-white">Telegram activity</h2>
      {/* Stats */}
      <FadeUp delay={0.06}>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[
            {
              label: "Messages received",
              value: msgCount,
              icon: <Send size={14} />,
              style: "text-sky-400",
              bg: "bg-sky-500/10 border-sky-500/25",
            },
            {
              label: "Tasks extracted",
              value: taskCount,
              icon: <CheckSquare size={14} />,
              style: "text-amber-400",
              bg: "bg-amber-500/10 border-amber-500/25",
            },
            {
              label: "Memories created",
              value: memCount,
              icon: <Brain size={14} />,
              style: "text-indigo-400",
              bg: "bg-indigo-500/10 border-indigo-500/25",
            },
            {
              label: "Pipeline yield",
              value: `${yieldPct}%`,
              icon: <Zap size={14} />,
              style: "text-emerald-400",
              bg: "bg-emerald-500/10 border-emerald-500/25",
            },
          ].map((s) => (
            <div key={s.label} className="rounded-2xl aurora-card p-4">
              <div
                className={`w-8 h-8 rounded-lg border flex items-center justify-center mb-3 ${s.bg} ${s.style}`}
              >
                {s.icon}
              </div>
              <p className="text-[10px] font-mono uppercase tracking-[0.15em] text-slate-400 mb-1">
                {s.label}
              </p>
              <p className="text-2xl font-bold font-mono tracking-tight text-white">
                {loading ? (
                  <span className="inline-block w-10 h-7 bg-white/[0.06] rounded animate-pulse" />
                ) : (
                  s.value
                )}
              </p>
            </div>
          ))}
        </div>
      </FadeUp>

      {/* Ready banner when empty */}
      {!loading && msgCount === 0 && (
        <FadeUp delay={0.1}>
          <div className="rounded-2xl aurora-panel p-6 space-y-4">
            <p className="text-sm font-semibold text-indigo-300">
              No Telegram activity yet
            </p>
            <p className="text-xs text-slate-400 leading-relaxed max-w-2xl">
              For bot setup, press Start in Telegram and choose Select Groups here.
              If the group is missing, send /link in it. If ordinary messages are missing,
              check the bot privacy settings.
            </p>
            <div className="flex items-center gap-2.5 pt-1 flex-wrap">
              {[
                "Signal arrives",
                "Whisper / Llama parse",
                "Confidence scored",
                "Sealed to Local Vault",
              ].map((step, i, arr) => (
                <div key={step} className="flex items-center gap-2">
                  <span className="text-xs font-mono text-slate-200 bg-white/[0.05] border border-white/10 px-3 py-1 rounded-lg">
                    {step}
                  </span>
                  {i < arr.length - 1 && (
                    <ArrowRight size={12} className="text-indigo-400" />
                  )}
                </div>
              ))}
            </div>
          </div>
        </FadeUp>
      )}

      {/* Three Columns */}
      <FadeUp delay={0.14}>
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          <PipelineColumn
            icon={<Send size={13} className="text-sky-400" />}
            label="Inbound Signals"
            count={msgCount}
            accent="bg-sky-500/10 border border-sky-500/25"
            loading={loading}
            emptyText="No messages received yet"
          >
            {data?.messages.map((msg) => {
              const text = parseRawPayload(msg.raw_payload);
              return (
                <div
                  key={msg.id}
                  className="rounded-xl border border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.05] p-4 space-y-2 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[9px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded border bg-sky-500/10 text-sky-300 border-sky-500/25">
                      incoming
                    </span>
                    <span className="text-[10px] font-mono text-slate-500 flex items-center gap-1">
                      <Clock size={9} />
                      {formatTime(msg.created_at)}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-200 break-words">
                    {text}
                  </p>
                </div>
              );
            })}
          </PipelineColumn>

          <PipelineColumn
            icon={<CheckSquare size={13} className="text-amber-400" />}
            label="Extracted Tasks"
            count={taskCount}
            accent="bg-amber-500/10 border border-amber-500/25"
            loading={loading}
            emptyText="No tasks extracted yet"
          >
            {data?.tasks.map((task) => {
              const pct = Math.round(task.confidence_score * 100);
              const prio = task.priority as keyof typeof PRIORITY_STYLE;
              const barColor =
                pct >= 80
                  ? "bg-emerald-400"
                  : pct >= 55
                  ? "bg-amber-400"
                  : "bg-rose-400";
              return (
                <div
                  key={task.id}
                  className="rounded-xl border border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.05] p-4 space-y-3 transition-colors"
                >
                  <p className="text-sm font-medium leading-snug text-white">
                    {task.title ?? task.description}
                  </p>
                  {task.title && task.description && (
                    <p className="text-xs text-slate-400 line-clamp-2">
                      {task.description}
                    </p>
                  )}
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`text-[9px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-md border ${
                        PRIORITY_STYLE[prio] ?? PRIORITY_STYLE.medium
                      }`}
                    >
                      {task.priority}
                    </span>
                    {task.due_date && (
                      <span className="text-[10px] font-mono text-amber-300 flex items-center gap-1">
                        <Clock size={9} /> {task.due_date}
                      </span>
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[9px] font-mono uppercase tracking-widest text-slate-500">
                        confidence
                      </span>
                      <span className="text-[10px] font-mono text-slate-300">
                        {pct}%
                      </span>
                    </div>
                    <div className="h-1.5 bg-white/[0.07] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </PipelineColumn>

          <PipelineColumn
            icon={<Brain size={13} className="text-indigo-400" />}
            label="Created Memories"
            count={memCount}
            accent="bg-indigo-500/10 border border-indigo-500/25"
            loading={loading}
            emptyText="No memories extracted yet"
          >
            {data?.memories.map((memory) => {
              const { tag, body } = parseMemoryText(memory.text);
              const tagStyle = tag ? TAG_STYLE[tag] ?? TAG_STYLE.GOAL : "";
              return (
                <div
                  key={memory.id}
                  className="rounded-xl border border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.05] p-4 space-y-2.5 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    {tag ? (
                      <span
                        className={`text-[9px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-md border ${tagStyle}`}
                      >
                        {tag}
                      </span>
                    ) : (
                      <span className="text-[9px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-md border bg-white/[0.06] text-slate-300 border-white/10">
                        memory
                      </span>
                    )}
                    <span className="text-[10px] font-mono text-slate-500 flex items-center gap-1">
                      <Clock size={9} />
                      {formatTime(memory.created_at)}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-200">
                    &ldquo;{body}&rdquo;
                  </p>
                </div>
              );
            })}
          </PipelineColumn>
        </div>
      </FadeUp>

      <VideoModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        src="/videos/twinlabs-connect-guide-36s.mp4"
        title="How to Connect Telegram & WhatsApp"
        subtitle="36-second walkthrough · Native group picker & voice notes"
      />
    </div>
  );
}
