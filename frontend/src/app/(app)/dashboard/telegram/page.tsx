"use client";

import Link from "next/link";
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
  CheckSquare,
  Brain,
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
  const date = new Date(/Z|[+-]\d\d:\d\d$/.test(iso) ? iso : iso + "Z");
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
  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:p-8 space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">Connections</h1>
        <div className="flex items-center gap-4 text-sm text-indigo-300">
          <button onClick={() => setGuideOpen(true)} className="flex items-center gap-2 hover:text-white">
            <Play size={15}/> Watch setup guide
          </button>
          <button onClick={() => void load(true)} disabled={refreshing} aria-label="Refresh activity" title="Refresh activity"
            className="rounded-xl border border-white/10 p-3 hover:bg-white/10">
            <RefreshCw size={16} className={refreshing ? "animate-spin" : ""}/>
          </button>
        </div>
      </header>
      {error && <p role="alert" className="flex gap-2 text-rose-300"><AlertCircle size={18}/>{error}</p>}
      <section className="rounded-2xl bg-[#10131c] border border-white/10 p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="rounded-full bg-sky-500/15 p-3 text-sky-300"><Send size={21}/></div>
            <div>
              <h2 className="font-semibold text-lg">Telegram groups</h2>
              <p className={telegramConnected ? "text-sm text-emerald-300" : "text-sm text-slate-400"}>
                {loading ? "Checking connection..." : telegramConnected ? "Bot linked" : "Connect through the TwinLabs bot"}
              </p>
            </div>
          </div>
          {!loading && !telegramConnected && <TelegramConnectButton
            token={getToken() ?? ""}
            onConnected={() => { setTelegramConnected(true); void load(true); }}
          />}
        </div>
        {!loading && !telegramConnected && (
          <ol className="list-decimal pl-5 space-y-2 text-sm text-slate-300">
            <li>Choose <strong>Link Telegram bot</strong>.</li>
            <li>In Telegram, tap <strong>Start</strong>. Typing /start yourself skips the account link.</li>
            <li>After the bot confirms your account, come back here to select a group.</li>
          </ol>
        )}
        {telegramConnected && <TelegramGroupPicker token={getToken() ?? ""} telegramConnected />}
        {telegramConnected && msgCount > 0 && <div className="flex flex-wrap gap-3 justify-between items-center text-sm">
          <span className="text-slate-300">Last message received {formatTime(data!.messages[0].created_at)}</span>
          <Link className="text-indigo-300 hover:underline" href="/dashboard/tasks">View tasks &rarr;</Link>
        </div>}
      </section>
      <details className="rounded-2xl border border-white/10 bg-[#10131c]">
        <summary className="cursor-pointer p-5 font-medium">Personal Telegram &amp; WhatsApp
          <span className="mt-1 block text-sm font-normal text-slate-400">Link a device by QR code and choose individual chats.</span>
        </summary>
        <PersonalChatsHub token={getToken() ?? ""} onChanged={() => void load(true)}/>
      </details>
      <details className="rounded-2xl border border-white/10 bg-[#10131c]">
        <summary className="cursor-pointer p-5 font-medium">Recent Telegram activity
          <span className="block text-sm font-normal text-slate-400 mt-1">{msgCount} messages &middot; {taskCount} tasks &middot; {memCount} memories</span>
        </summary>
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

      </details>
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
