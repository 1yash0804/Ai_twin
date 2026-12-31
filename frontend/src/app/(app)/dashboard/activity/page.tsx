"use client";

import { useEffect, useState } from "react";
import { FadeUp } from "@/components/animation/MotionWrappers";
import { Brain, CheckSquare, Send, MessageCircle } from "lucide-react";
import { fetchMeActivities, type ActivityItem } from "@/lib/api";
import { getToken } from "@/lib/auth";

function cleanText(text: string): string {
  let t = text.replace(/^(user|assistant):\s*/i, "");
  t = t.replace(/^\[From ([^\]]+)\]\s*/i, "");
  t = t.replace(/^\[[A-Z_]+\]\s*/, "");
  return t.trim();
}

function getSenderName(text: string): string | null {
  const match = text.match(/^\[From ([^,\]]+)/i);
  return match ? match[1].trim() : null;
}

function getGroupName(text: string): string | null {
  const match = text.match(/in ([^\]]+)\]/i);
  return match ? match[1].trim() : null;
}

function getMemoryTag(text: string): string | null {
  const match = text.match(/^\[[A-Z_]+\]/);
  if (!match) return null;
  return match[0].replace(/[\[\]]/g, "").replace("_", " ");
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const diff = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 172800) return "yesterday";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

const TAG_STYLES: Record<string, string> = {
  GOAL: "bg-indigo-500/15 text-indigo-300 border-indigo-400/30",
  PREFERENCE: "bg-amber-500/15 text-amber-300 border-amber-400/30",
  "PERSONAL FACT": "bg-emerald-500/15 text-emerald-300 border-emerald-400/30",
  COMMITMENT: "bg-rose-500/15 text-rose-300 border-rose-400/30",
};

function ActivityCard({ item, index }: { item: ActivityItem; index: number }) {
  const clean = cleanText(item.text);
  const sender = getSenderName(item.text);
  const group = getGroupName(item.text);
  const tag = item.type === "memory" ? getMemoryTag(item.text) : null;

  if (item.text.startsWith("user:") || item.text.startsWith("assistant:"))
    return null;

  const isMemory = item.type === "memory";
  const isTelegram = item.source === "telegram";

  return (
    <FadeUp delay={Math.min(index * 0.05, 0.25)}>
      <div className="relative pl-16 pb-7 last:pb-0">
        <div className="absolute top-7 left-[25px] bottom-0 w-px bg-white/10" />

        <div
          className={`absolute top-0 left-0 w-13 h-13 rounded-2xl z-10 flex items-center justify-center border ${
            isMemory
              ? "bg-indigo-500/10 border-indigo-400/30"
              : "bg-amber-500/10 border-amber-400/30"
          }`}
        >
          {isTelegram ? (
            <Send size={18} className="text-sky-400" />
          ) : isMemory ? (
            <Brain size={18} className="text-indigo-400" />
          ) : (
            <CheckSquare size={18} className="text-amber-400" />
          )}
        </div>

        <div className="rounded-2xl aurora-card p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-2 flex-1 min-w-0">
              <p className="text-[10px] font-mono uppercase tracking-widest text-slate-400">
                {isMemory ? "Memory captured" : "Commitment extracted"}
              </p>
              <p className="text-base font-medium leading-snug text-white">
                {clean || "Activity recorded"}
              </p>

              <div className="flex items-center flex-wrap gap-2 pt-0.5">
                {tag && (
                  <span
                    className={`text-[9px] font-mono font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md border ${
                      TAG_STYLES[tag] ??
                      "bg-white/[0.06] text-slate-300 border-white/10"
                    }`}
                  >
                    {tag}
                  </span>
                )}
                {sender ? (
                  <span className="text-[11px] font-mono flex items-center gap-1 text-slate-400">
                    <MessageCircle size={10} />
                    {sender}
                    {group ? ` in ${group}` : ""}
                  </span>
                ) : (
                  <span className="text-[11px] font-mono uppercase tracking-wide text-slate-500">
                    {item.source || "system"}
                  </span>
                )}
                {item.type === "task" && item.status && (
                  <span
                    className={`text-[9px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-md border ${
                      item.status === "pending"
                        ? "bg-amber-500/15 text-amber-300 border-amber-400/30"
                        : "bg-emerald-500/15 text-emerald-300 border-emerald-400/30"
                    }`}
                  >
                    {item.status}
                  </span>
                )}
              </div>
            </div>

            <div className="text-right shrink-0 space-y-2">
              <p className="text-[11px] font-mono text-slate-500">
                {formatTime(item.created_at)}
              </p>
              <div
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border ${
                  isMemory
                    ? "bg-indigo-500/10 text-indigo-300 border-indigo-400/25"
                    : "bg-amber-500/10 text-amber-300 border-amber-400/25"
                }`}
              >
                <div
                  className={`w-1.5 h-1.5 rounded-full ${
                    isMemory ? "bg-indigo-400" : "bg-amber-400"
                  }`}
                />
                <span className="text-[9px] font-mono uppercase tracking-widest">
                  {item.type}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </FadeUp>
  );
}

export default function ActivityLogPage() {
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const token = getToken();
        if (!token) throw new Error("Not authenticated");
        const data = await fetchMeActivities(token);
        setActivities(data);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load activity"
        );
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  const filtered = activities.filter(
    (a) => !a.text.startsWith("user:") && !a.text.startsWith("assistant:")
  );

  const taskCount = filtered.filter((a) => a.type === "task").length;
  const memoryCount = filtered.filter((a) => a.type === "memory").length;

  return (
    <div className="min-h-full p-6 lg:p-8 space-y-7">
      <FadeUp>
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-white">
            Activity Log
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Chronological timeline of tasks and memories extracted across your
            channels.
          </p>
        </div>
      </FadeUp>

      <FadeUp delay={0.06}>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl aurora-card">
            <CheckSquare size={15} className="text-amber-400" />
            <span className="text-sm font-mono font-bold text-white">
              {taskCount}
            </span>
            <span className="text-xs text-slate-400">tasks</span>
          </div>
          <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl aurora-card">
            <Brain size={15} className="text-indigo-400" />
            <span className="text-sm font-mono font-bold text-white">
              {memoryCount}
            </span>
            <span className="text-xs text-slate-400">memories</span>
          </div>
        </div>
      </FadeUp>

      <div className="max-w-3xl pt-2">
        {loading && (
          <div className="pl-16 space-y-6">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="flex gap-4">
                <div className="w-13 h-13 rounded-2xl bg-white/[0.05] animate-pulse shrink-0" />
                <div className="flex-1 rounded-2xl bg-white/[0.05] animate-pulse h-24" />
              </div>
            ))}
          </div>
        )}

        {!loading && error && (
          <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-4 py-3">
            {error}
          </div>
        )}

        {!loading && !error && filtered.length === 0 && (
          <div className="rounded-2xl aurora-panel p-12 text-center text-sm text-slate-400">
            No activity yet — connect Telegram or WhatsApp to begin capturing.
          </div>
        )}

        {!loading &&
          !error &&
          filtered.map((item, i) => (
            <ActivityCard key={item.id} item={item} index={i} />
          ))}
      </div>
    </div>
  );
}
