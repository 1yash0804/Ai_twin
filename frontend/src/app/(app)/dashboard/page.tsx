"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { FadeUp } from "@/components/animation/MotionWrappers";
import { OneClickConnectHub } from "@/components/dashboard/OneClickConnectHub";
import { TiltCard3D } from "@/components/ui/TiltCard3D";
import {
  fetchMeActivities,
  fetchMeStats,
  type ActivityItem,
  type DailySeries,
} from "@/lib/api";
import { getLocalMemories, getLocalTasks, syncVaultFromServer } from "@/lib/vault";
import { getToken } from "@/lib/auth";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Brain,
  CheckSquare,
  Clock,
  Command,
  MessageSquare,
  Send,
  Sparkles,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { triggerCommandPalette } from "@/components/dashboard/CommandPalette";

const NeuralTwinOrb3D = dynamic(
  () => import("@/components/three/NeuralTwinOrb3D"),
  {
    ssr: false,
    loading: () => (
      <div className="h-44 w-full rounded-xl bg-white/[0.02] animate-pulse" />
    ),
  }
);

type DashboardData = {
  messages_responded: number;
  tasks_extracted: number;
  memories_created: number;
  daily_series?: DailySeries;
};

function cleanActivityText(text: string): string {
  let t = text.replace(/^(user|assistant):\s*/i, "");
  t = t.replace(/^\[From [^\]]+\]\s*/i, "");
  t = t.replace(/^\[[A-Z_]+\]\s*/, "");
  return t.trim();
}
function getActivityMeta(item: ActivityItem): string {
  const match = item.text.match(/^\[From ([^\]]+)\]/i);
  if (match) return match[1];
  if (item.source === "telegram") return "Telegram";
  if (item.source === "whatsapp") return "WhatsApp";
  if (item.source === "manual") return "Manual";
  return item.source || "System";
}
function getMemoryTag(text: string): string | null {
  const match = text.match(/^\[([A-Z_]+)\]/);
  return match ? match[1].replace("_", " ") : null;
}
function formatTime(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const diff = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function AnimatedNumber({ value, loading }: { value: number; loading: boolean }) {
  const [display, setDisplay] = useState(0);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (loading) return;
    const start = performance.now();
    const duration = 900;
    const tick = (now: number) => {
      const p = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 4);
      setDisplay(Math.round(value * eased));
      if (p < 1) rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [value, loading]);

  if (loading)
    return (
      <span className="inline-block w-16 h-10 rounded-lg bg-white/[0.06] animate-pulse" />
    );
  return <>{display.toLocaleString()}</>;
}

function MiniSparkline({
  accent,
  data,
}: {
  accent: string;
  data?: number[];
}) {
  const series = data && data.length >= 2 ? data : [0, 0, 0, 0, 0, 0, 0];
  const maxVal = Math.max(...series, 1);
  const stepX = 100 / Math.max(series.length - 1, 1);
  const points = series
    .map((val, idx) => {
      const y = 72 - (val / maxVal) * 58;
      return `${(idx * stepX).toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const colorMap: Record<string, string> = {
    emerald: "#10B981",
    sky: "#38BDF8",
    iris: "#818CF8",
    amber: "#F59E0B",
  };
  return (
    <svg
      width="104"
      height="30"
      viewBox="0 0 100 80"
      preserveAspectRatio="none"
      className="opacity-75"
    >
      <polyline
        points={points}
        fill="none"
        stroke={colorMap[accent] ?? "#10B981"}
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const ACCENT = {
  emerald: {
    text: "text-emerald-400",
    border: "border-emerald-500/25",
    iconBg: "bg-emerald-500/10",
    glow: "rgba(16, 185, 129, 0.16)",
  },
  sky: {
    text: "text-sky-400",
    border: "border-sky-500/25",
    iconBg: "bg-sky-500/10",
    glow: "rgba(56, 189, 248, 0.16)",
  },
  iris: {
    text: "text-indigo-400",
    border: "border-indigo-500/25",
    iconBg: "bg-indigo-500/10",
    glow: "rgba(129, 140, 248, 0.18)",
  },
  amber: {
    text: "text-amber-400",
    border: "border-amber-500/25",
    iconBg: "bg-amber-500/10",
    glow: "rgba(245, 158, 11, 0.16)",
  },
} as const;

type StatCardItem = {
  title: string;
  value: number;
  icon: React.ElementType;
  accent: keyof typeof ACCENT;
  delta: string;
  href: string;
  sparkData?: number[];
};

function StatCard({ card, loading }: { card: StatCardItem; loading: boolean }) {
  const Icon = card.icon;
  const a = ACCENT[card.accent];

  return (
    <Link href={card.href} className="block">
      <TiltCard3D glowColor={a.glow} className="p-5 h-full">
        <div className="flex flex-col justify-between gap-5 h-full">
          <div className="flex items-start justify-between">
            <div
              className={`w-9 h-9 rounded-xl ${a.iconBg} border ${a.border} flex items-center justify-center`}
            >
              <Icon className={`w-4 h-4 ${a.text}`} />
            </div>
            <MiniSparkline accent={card.accent} data={card.sparkData} />
          </div>

          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-slate-400 mb-1.5">
              {card.title}
            </p>
            <p className="text-[2.5rem] font-bold tracking-tight leading-none text-white font-mono">
              <AnimatedNumber value={card.value} loading={loading} />
            </p>
            <div className="flex items-center gap-1 mt-2.5">
              <ArrowUpRight className={`w-3.5 h-3.5 ${a.text}`} />
              <span className={`text-xs font-medium ${a.text}`}>
                {card.delta}
              </span>
            </div>
          </div>
        </div>
      </TiltCard3D>
    </Link>
  );
}

function SourceIcon({ source, type }: { source: string; type: string }) {
  if (source === "telegram")
    return (
      <div className="w-8 h-8 rounded-lg bg-sky-500/10 border border-sky-500/25 flex items-center justify-center shrink-0">
        <Send className="w-3.5 h-3.5 text-sky-400" />
      </div>
    );
  if (type === "memory")
    return (
      <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-center shrink-0">
        <Brain className="w-3.5 h-3.5 text-indigo-400" />
      </div>
    );
  return (
    <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/25 flex items-center justify-center shrink-0">
      <CheckSquare className="w-3.5 h-3.5 text-amber-400" />
    </div>
  );
}

export default function DashboardOverview() {
  const router = useRouter();
  const [stats, setStats] = useState<DashboardData | null>(null);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [time, setTime] = useState("");

  useEffect(() => {
    const tick = () =>
      setTime(
        new Date().toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
        })
      );
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const loadData = useCallback(async () => {
    const token = getToken();
    if (!token) {
      router.replace("/login");
      return;
    }
    try {
      setError(null);
      await syncVaultFromServer(token).catch(() => null);
      const [statsRes, activitiesRes, localTasks, localMemories] =
        await Promise.all([
          fetchMeStats(token),
          fetchMeActivities(token),
          getLocalTasks(),
          getLocalMemories(),
        ]);
      setStats({
        messages_responded: statsRes.messages_responded,
        tasks_extracted: statsRes.tasks_extracted + localTasks.length,
        memories_created: statsRes.memories_created + localMemories.length,
        daily_series: statsRes.daily_series,
      });
      setActivities(activitiesRes.slice(0, 8));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load dashboard data."
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const cards = useMemo<StatCardItem[]>(
    () => [
      {
        title: "Messages Responded",
        value: stats?.messages_responded ?? 0,
        icon: MessageSquare,
        accent: "sky",
        delta: "7-day AI Twin replies",
        href: "/dashboard/twin",
        sparkData: stats?.daily_series?.messages,
      },
      {
        title: "Tasks Extracted",
        value: stats?.tasks_extracted ?? 0,
        icon: Clock,
        accent: "amber",
        delta: "7-day Kanban & Table",
        href: "/dashboard/tasks",
        sparkData: stats?.daily_series?.tasks,
      },
      {
        title: "Memories Captured",
        value: stats?.memories_created ?? 0,
        icon: Brain,
        accent: "iris",
        delta: "7-day 3D Graph",
        href: "/dashboard/memory",
        sparkData: stats?.daily_series?.memories,
      },
      {
        title: "Recent Signals",
        value: activities.length,
        icon: Activity,
        accent: "emerald",
        delta: "7-day live timeline",
        href: "/dashboard/activity",
        sparkData: stats?.daily_series?.signals,
      },
    ],
    [stats, activities.length]
  );

  const totalKnowledgeNodes =
    (stats?.tasks_extracted ?? 0) + (stats?.memories_created ?? 0);

  return (
    <div className="min-h-full p-6 lg:p-8 space-y-7">
      {/* Header */}
      <FadeUp>
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2 mb-2.5">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
              </span>
              <span className="text-[11px] font-mono text-slate-400 uppercase tracking-[0.2em]">
                live telemetry · {time}
              </span>
            </div>
            <h1 className="text-3xl font-semibold tracking-tight text-white">
              Operational Snapshot
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Real-time commitments, local-first vault intelligence, and 3D twin state.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={triggerCommandPalette}
              className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium aurora-card text-slate-300 hover:text-white"
            >
              <Command size={13} className="text-indigo-400" />
              Command
              <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/10 text-slate-400">
                ⌘K
              </kbd>
            </button>
            <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-mono border border-emerald-500/25 bg-emerald-500/10 text-emerald-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              API Connected
            </div>
          </div>
        </div>
      </FadeUp>

      {error && (
        <div className="text-xs font-medium text-rose-300 border border-rose-500/25 bg-rose-500/10 rounded-xl px-4 py-3">
          ✗ {error}
        </div>
      )}

      {/* 1-Click Quick Connect Hub */}
      <FadeUp delay={0.04}>
        <OneClickConnectHub onSynced={() => void loadData()} />
      </FadeUp>

      {/* 4 Interactive 3D-Tilt Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {cards.map((card, i) => (
          <FadeUp key={card.title} delay={i * 0.06}>
            <StatCard card={card} loading={loading} />
          </FadeUp>
        ))}
      </div>

      {/* Bottom Grid: Activity Feed + Live 3D Neural Core */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Left: Activity Feed */}
        <div className="xl:col-span-2 flex flex-col gap-3">
          <FadeUp delay={0.2}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <h2 className="text-base font-semibold text-white">
                  Recent Extractions
                </h2>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              </div>
              <Link
                href="/dashboard/activity"
                className="text-[11px] font-mono text-indigo-400 hover:text-indigo-300 uppercase tracking-wider"
              >
                Full timeline →
              </Link>
            </div>
          </FadeUp>

          <FadeUp delay={0.24}>
            <div className="rounded-2xl overflow-hidden aurora-panel divide-y divide-white/[0.06]">
              {loading && (
                <div className="p-5 space-y-4">
                  {[...Array(4)].map((_, i) => (
                    <div key={i} className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-white/[0.05] animate-pulse shrink-0" />
                      <div className="flex-1 space-y-2">
                        <div
                          className="h-3.5 bg-white/[0.05] rounded animate-pulse"
                          style={{ width: `${60 + i * 7}%` }}
                        />
                        <div className="h-2.5 bg-white/[0.04] rounded animate-pulse w-1/4" />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {!loading && activities.length === 0 && (
                <div className="p-12 text-center space-y-2">
                  <Sparkles className="w-5 h-5 text-indigo-400/60 mx-auto" />
                  <p className="text-sm text-slate-400">
                    No extractions yet — connect Telegram or WhatsApp above to start capturing.
                  </p>
                </div>
              )}

              {!loading &&
                activities.map((item, idx) => {
                  const cleanText = cleanActivityText(item.text);
                  const meta = getActivityMeta(item);
                  const tag =
                    item.type === "memory" ? getMemoryTag(item.text) : null;

                  if (
                    item.type === "memory" &&
                    (item.text.startsWith("user:") ||
                      item.text.startsWith("assistant:"))
                  )
                    return null;

                  return (
                    <div
                      key={item.id}
                      className={`group px-4 py-3.5 flex items-center justify-between gap-4 hover:bg-white/[0.03] transition-colors ${
                        idx === 0
                          ? "bg-emerald-500/[0.05] border-l-2 border-l-emerald-400"
                          : ""
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <SourceIcon source={item.source} type={item.type} />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-100 truncate">
                            {cleanText || "Activity recorded"}
                          </p>
                          <div className="flex items-center gap-2 mt-0.5">
                            {tag && (
                              <span className="text-[9px] font-mono font-semibold uppercase tracking-wider bg-indigo-500/15 text-indigo-300 px-1.5 py-0.5 rounded border border-indigo-400/25">
                                {tag}
                              </span>
                            )}
                            <span className="text-[11px] font-mono text-slate-400">
                              {meta}
                            </span>
                            <span className="text-slate-600">·</span>
                            <span className="text-[11px] font-mono text-slate-500">
                              {formatTime(item.created_at)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <span
                        className={`shrink-0 px-2.5 py-1 rounded-md border font-mono font-semibold text-[10px] uppercase tracking-wider ${
                          item.type === "memory"
                            ? "bg-indigo-500/10 text-indigo-300 border-indigo-400/25"
                            : "bg-amber-500/10 text-amber-300 border-amber-400/25"
                        }`}
                      >
                        {item.type}
                      </span>
                    </div>
                  );
                })}
            </div>
          </FadeUp>
        </div>

        {/* Right Column: Interactive 3D Neural Core + Quick Launch */}
        <div className="space-y-4">
          <FadeUp delay={0.28}>
            <div className="rounded-2xl aurora-panel p-5 space-y-4 relative overflow-hidden">
              <div className="h-[1px] absolute top-0 inset-x-0 bg-gradient-to-r from-transparent via-indigo-400/50 to-transparent" />

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-indigo-400">
                    3D Neural Telemetry
                  </p>
                  <h3 className="text-base font-semibold text-white mt-0.5">
                    Twin Knowledge Core
                  </h3>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-300">
                  {totalKnowledgeNodes} nodes
                </span>
              </div>

              {/* Live 3D Neural Twin Orb */}
              <div className="rounded-xl bg-[#06070A]/80 border border-white/[0.07] overflow-hidden">
                <NeuralTwinOrb3D
                  nodeCount={totalKnowledgeNodes}
                  className="h-44 w-full"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <Link
                  href="/dashboard/twin"
                  className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-white text-[#06070A] text-xs font-semibold hover:bg-slate-200 transition-colors"
                >
                  <span>Ask AI Twin</span>
                  <ArrowRight size={13} />
                </Link>
                <Link
                  href="/dashboard/memory"
                  className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-xs font-medium text-white transition-colors"
                >
                  <span>3D Memory</span>
                  <Brain size={13} className="text-indigo-400" />
                </Link>
              </div>
            </div>
          </FadeUp>
        </div>
      </div>
    </div>
  );
}
