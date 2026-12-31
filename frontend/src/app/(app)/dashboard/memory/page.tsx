"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, useMemo } from "react";
import type { ReactNode } from "react";
import { FadeUp } from "@/components/animation/MotionWrappers";
import { TiltCard3D } from "@/components/ui/TiltCard3D";
import {
  Brain,
  MessageCircle,
  Send,
  Search,
  X,
  Lock,
  Trash2,
  Copy,
  Check,
  LayoutGrid,
  Orbit,
} from "lucide-react";
import { deleteMemory, fetchMeMemories, type Memory } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { useDebounce } from "@/lib/useDebounce";
import {
  deleteLocalMemory,
  getLocalMemories,
  syncVaultFromServer,
} from "@/lib/vault";

const MemoryConstellation3D = dynamic(
  () => import("@/components/three/MemoryConstellation3D"),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-[540px] rounded-2xl sky-panel animate-pulse flex items-center justify-center text-xs font-mono text-slate-600">
        Initializing 3D Neural Constellation...
      </div>
    ),
  }
);

function parseMemoryText(text: string): { tag: string | null; body: string } {
  const match = text.match(/^\[([A-Z_]+)\]\s*([\s\S]+)/);
  if (match) return { tag: match[1], body: match[2] };
  return { tag: null, body: text };
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

const TAG_CONFIG: Record<
  string,
  {
    label: string;
    pill: string;
    borderLeft: string;
    glow: string;
  }
> = {
  GOAL: {
    label: "Goal",
    pill: "bg-sky-500/15 text-sky-800 border-sky-400/30",
    borderLeft: "border-l-sky-400",
    glow: "rgba(129, 140, 248, 0.16)",
  },
  PREFERENCE: {
    label: "Preference",
    pill: "bg-amber-500/15 text-amber-800 border-amber-400/30",
    borderLeft: "border-l-amber-400",
    glow: "rgba(245, 158, 11, 0.15)",
  },
  PERSONAL_FACT: {
    label: "Personal Fact",
    pill: "bg-emerald-500/15 text-emerald-800 border-emerald-400/30",
    borderLeft: "border-l-emerald-400",
    glow: "rgba(16, 185, 129, 0.15)",
  },
  COMMITMENT: {
    label: "Commitment",
    pill: "bg-rose-500/15 text-rose-800 border-rose-400/30",
    borderLeft: "border-l-rose-400",
    glow: "rgba(251, 113, 133, 0.15)",
  },
};

const DEFAULT_TAG = {
  label: "Memory",
  pill: "bg-sky-500/15 text-sky-800 border-sky-400/30",
  borderLeft: "border-l-sky-400",
  glow: "rgba(56, 189, 248, 0.14)",
};

const SOURCE_CONFIG: Record<
  string,
  { icon: ReactNode; label: string; style: string }
> = {
  telegram: {
    icon: <Send size={11} strokeWidth={2} />,
    label: "Telegram",
    style: "bg-sky-500/10 text-sky-800 border-sky-500/25",
  },
  whatsapp: {
    icon: <MessageCircle size={11} strokeWidth={2} />,
    label: "WhatsApp",
    style: "bg-emerald-500/10 text-emerald-800 border-emerald-500/25",
  },
  chat: {
    icon: <MessageCircle size={11} strokeWidth={2} />,
    label: "Chat",
    style: "bg-sky-500/10 text-sky-800 border-sky-500/25",
  },
};

const FALLBACK_SOURCE = {
  icon: <Brain size={11} strokeWidth={2} />,
  label: "System",
  style: "bg-slate-100 text-slate-700 border-slate-200",
};

const FILTER_TABS = [
  "All",
  "Goal",
  "Preference",
  "Personal Fact",
  "Commitment",
];

function MemoryCard({
  memory,
  index,
  onDelete,
}: {
  memory: Memory;
  index: number;
  onDelete: (memory: Memory) => void;
}) {
  const [copied, setCopied] = useState(false);
  const { tag, body } = parseMemoryText(memory.text);
  const tagCfg = tag ? TAG_CONFIG[tag] ?? DEFAULT_TAG : DEFAULT_TAG;
  const srcCfg = SOURCE_CONFIG[memory.source?.toLowerCase()] ?? FALLBACK_SOURCE;

  const handleCopy = () => {
    navigator.clipboard?.writeText(body).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <FadeUp delay={Math.min(index * 0.04, 0.24)}>
      <TiltCard3D
        glowColor={tagCfg.glow}
        maxTilt={5}
        className={`h-full border-l-[3px] ${tagCfg.borderLeft}`}
      >
        <div className="flex flex-col h-full p-5 gap-4">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-[11px] font-mono font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md border ${tagCfg.pill}`}
            >
              {tagCfg.label}
            </span>

            <span
              className={`flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-md border ${srcCfg.style}`}
            >
              {srcCfg.icon}
              {srcCfg.label}
            </span>
          </div>

          <p className="text-sm font-medium leading-relaxed flex-1 text-slate-950">
            &ldquo;{body}&rdquo;
          </p>

          <div className="flex items-center justify-between pt-3 border-t border-slate-200">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono text-slate-600">
                {formatDate(memory.created_at)}
              </span>
              {memory.id < 0 && (
                <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-800 border border-emerald-500/25">
                  <Lock size={9} /> Vault
                </span>
              )}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleCopy}
                title="Copy memory"
                className="p-1.5 rounded-lg text-slate-600 hover:text-slate-950 hover:bg-slate-100 transition-colors"
              >
                {copied ? (
                  <Check size={12} className="text-emerald-800" />
                ) : (
                  <Copy size={12} />
                )}
              </button>
              <button
                type="button"
                onClick={() => onDelete(memory)}
                title="Delete memory"
                className="p-1.5 rounded-lg text-slate-600 hover:text-rose-800 hover:bg-rose-500/10 transition-colors"
              >
                <Trash2 size={12} />
              </button>
            </div>
          </div>
        </div>
      </TiltCard3D>
    </FadeUp>
  );
}

function SkeletonCard() {
  return (
    <div className="rounded-2xl sky-control p-5 space-y-4 animate-pulse">
      <div className="flex justify-between">
        <div className="h-5 w-20 rounded-md bg-slate-100" />
        <div className="h-5 w-16 rounded-md bg-slate-100" />
      </div>
      <div className="space-y-2">
        <div className="h-3.5 bg-slate-100 rounded w-full" />
        <div className="h-3.5 bg-slate-100 rounded w-5/6" />
        <div className="h-3.5 bg-slate-100 rounded w-4/6" />
      </div>
      <div className="pt-3 border-t border-slate-200 flex justify-between">
        <div className="h-3 w-20 rounded bg-slate-100" />
        <div className="h-5 w-5 rounded-full bg-slate-100" />
      </div>
    </div>
  );
}

export default function MemoryPage() {
  const [memories, setMemories] = useState<Memory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 200);
  const [activeFilter, setActiveFilter] = useState("All");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [viewMode, setViewMode] = useState<"grid" | "3d">("grid");

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const token = getToken();
        if (!token) throw new Error("Not authenticated");
        await syncVaultFromServer(token).catch(() => null);
        const [serverMems, localMems] = await Promise.all([
          fetchMeMemories(token),
          getLocalMemories(),
        ]);
        const merged = [...localMems, ...serverMems].sort(
          (a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
        setMemories(merged);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load memories"
        );
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  const handleDeleteMemory = async (memory: Memory) => {
    const previous = memories;
    // Optimistic UI removal — restore snapshot if deletion fails
    setMemories((prev) => prev.filter((m) => m.id !== memory.id));
    try {
      if (memory.id < 0) {
        await deleteLocalMemory(memory.id);
      } else {
        const token = getToken();
        if (!token) throw new Error("Not authenticated");
        await deleteMemory(token, memory.id);
      }
    } catch (err) {
      setMemories(previous);
      setError(err instanceof Error ? err.message : "Failed to delete memory");
    }
  };

  const shown = useMemo(() => {
    return memories.filter((m) => {
      const { tag, body } = parseMemoryText(m.text);
      const label = tag ? TAG_CONFIG[tag]?.label ?? "Memory" : "Memory";
      const matchesFilter = activeFilter === "All" || label === activeFilter;
      const matchesSource =
        sourceFilter === "all" ||
        (m.source ?? "").toLowerCase() === sourceFilter;
      const q = debouncedSearch.trim().toLowerCase();
      const matchesSearch = q === "" || body.toLowerCase().includes(q);
      return matchesFilter && matchesSource && matchesSearch;
    });
  }, [memories, activeFilter, sourceFilter, debouncedSearch]);

  return (
    <div className="min-h-full p-4 sm:p-8 space-y-7">
      {/* Header + 3D View Switcher */}
      <FadeUp>
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-slate-950">
              Memories
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Long-term preferences, goals, and facts — explore as cards or in
              3D neural space.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {/* Grid vs 3D Constellation Toggle */}
            <div className="inline-flex p-1 rounded-xl bg-slate-50 border border-slate-200">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  viewMode === "grid"
                    ? "sky-action"
                    : "text-slate-600 hover:text-slate-950"
                }`}
              >
                <LayoutGrid size={13} />
                Cards
              </button>
              <button
                type="button"
                onClick={() => setViewMode("3d")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  viewMode === "3d"
                    ? "sky-action"
                    : "text-slate-600 hover:text-slate-950"
                }`}
              >
                <Orbit size={13} />
                3D Constellation
              </button>
            </div>

            {!loading && (
              <div className="hidden sm:flex items-center gap-2 px-3.5 py-2 rounded-xl sky-control">
                <Brain size={14} className="text-sky-800" />
                <span className="text-sm font-mono font-bold text-slate-950">
                  {memories.length}
                </span>
                <span className="text-xs text-slate-600">stored</span>
              </div>
            )}
          </div>
        </div>
      </FadeUp>

      {/* Search + Filters */}
      {!loading && !error && memories.length > 0 && (
        <FadeUp delay={0.06}>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-1 max-w-sm px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 focus-within:border-sky-400/60 transition-colors">
              <Search size={14} className="text-slate-600 shrink-0" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search memories..."
                className="bg-transparent outline-none w-full text-sm text-slate-950 placeholder-slate-500"
              />
              {search && (
                <button type="button" onClick={() => setSearch("")}>
                  <X size={13} className="text-slate-600 hover:text-slate-950" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 bg-slate-50 text-slate-700 outline-none focus:border-sky-400/60"
              >
                <option value="all">All sources</option>
                <option value="telegram">Telegram</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="chat">Chat</option>
              </select>
              {FILTER_TABS.map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveFilter(tab)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    activeFilter === tab
                      ? "sky-action"
                      : "bg-slate-50 border border-slate-200 text-slate-600 hover:text-slate-950"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>
        </FadeUp>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      )}

      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[...Array(6)].map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      )}

      {!loading && !error && memories.length === 0 && (
        <div className="rounded-2xl sky-panel py-20 text-center space-y-2">
          <Brain size={22} className="text-sky-800 mx-auto" />
          <p className="text-sm font-medium text-slate-700">No memories yet</p>
          <p className="text-xs text-slate-600">
            Start chatting with your AI Twin or send a Telegram/WhatsApp message
            to extract memories automatically.
          </p>
        </div>
      )}

      {!loading && !error && memories.length > 0 && shown.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 gap-2">
          <p className="text-sm text-slate-600">
            No memories match your current filters.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setActiveFilter("All");
              setSourceFilter("all");
            }}
            className="text-xs font-mono text-sky-800 hover:underline"
          >
            Clear filters
          </button>
        </div>
      )}

      {/* Main Content: 3D Constellation OR Card Grid */}
      {!loading && !error && shown.length > 0 && (
        <>
          {viewMode === "3d" ? (
            <FadeUp>
              <MemoryConstellation3D
                memories={shown}
                onDelete={handleDeleteMemory}
              />
            </FadeUp>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {shown.map((memory, i) => (
                <MemoryCard
                  key={memory.id}
                  memory={memory}
                  index={i}
                  onDelete={handleDeleteMemory}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
