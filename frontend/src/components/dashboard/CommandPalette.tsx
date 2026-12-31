"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  ArrowRight,
  Brain,
  CheckSquare,
  LayoutDashboard,
  Lock,
  RefreshCw,
  Search,
  Send,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import { fetchMeMemories, fetchMeTasks, type Memory, type Task } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { getLocalMemories, getLocalTasks, syncVaultFromServer } from "@/lib/vault";

export const OPEN_COMMAND_PALETTE_EVENT = "twinlabs:open-command-palette";

type CommandItem = {
  id: string;
  group: "Pages" | "Quick Actions" | "Tasks" | "Memories";
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  onSelect: () => void;
};

export function triggerCommandPalette() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(OPEN_COMMAND_PALETTE_EVENT));
  }
}

export default function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [memories, setMemories] = useState<Memory[]>([]);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadData = useCallback(async () => {
    const token = getToken();
    if (!token) return;
    try {
      const [sTasks, lTasks, sMems, lMems] = await Promise.all([
        fetchMeTasks(token).catch(() => []),
        getLocalTasks().catch(() => []),
        fetchMeMemories(token).catch(() => []),
        getLocalMemories().catch(() => []),
      ]);
      setTasks([...lTasks, ...sTasks].slice(0, 25));
      setMemories([...lMems, ...sMems].slice(0, 25));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQuery("");
        setActiveIndex(0);
        if (!open) void loadData();
        setOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    const onCustomOpen = () => { setQuery(""); setActiveIndex(0); void loadData(); setOpen(true); };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener(OPEN_COMMAND_PALETTE_EVENT, onCustomOpen);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(OPEN_COMMAND_PALETTE_EVENT, onCustomOpen);
    };
  }, [open, loadData]);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 30);
    return () => clearTimeout(timer);
  }, [open]);

  const go = useCallback(
    (href: string) => {
      setOpen(false);
      router.push(href);
    },
    [router]
  );

  const handleQuickSync = useCallback(async () => {
    const token = getToken();
    if (!token) return;
    setSyncNotice("Syncing encrypted vault...");
    try {
      const res = await syncVaultFromServer(token);
      setSyncNotice(
        `Synced ${res.syncedTasks} task(s) & ${res.syncedMemories} memory item(s)`
      );
      setTimeout(() => {
        setSyncNotice(null);
        setOpen(false);
      }, 1200);
    } catch {
      setSyncNotice("Vault already up to date");
      setTimeout(() => setSyncNotice(null), 1500);
    }
  }, []);

  const allItems = useMemo<CommandItem[]>(() => {
    const nav: CommandItem[] = [
      {
        id: "nav-overview",
        group: "Pages",
        title: "Overview Dashboard",
        subtitle: "Live snapshot, quick connect & 3D telemetry",
        icon: <LayoutDashboard size={15} className="text-indigo-400" />,
        onSelect: () => go("/dashboard"),
      },
      {
        id: "nav-tasks",
        group: "Pages",
        title: "Tasks",
        subtitle: "Manage tasks in Table or Kanban view",
        icon: <CheckSquare size={15} className="text-amber-400" />,
        onSelect: () => go("/dashboard/tasks"),
      },
      {
        id: "nav-memory",
        group: "Pages",
        title: "Memories",
        subtitle: "Explore memories in Grid or interactive 3D space",
        icon: <Brain size={15} className="text-indigo-400" />,
        onSelect: () => go("/dashboard/memory"),
      },
      {
        id: "nav-twin",
        group: "Pages",
        title: "AI Twin Chat & Document Brain",
        subtitle: "Chat with your twin or upload PDF/TXT files",
        icon: <Sparkles size={15} className="text-emerald-400" />,
        onSelect: () => go("/dashboard/twin"),
      },
      {
        id: "nav-telegram",
        group: "Pages",
        title: "Connections",
        subtitle: "Inspect raw messages, extracted tasks & yield",
        icon: <Send size={15} className="text-sky-400" />,
        onSelect: () => go("/dashboard/telegram"),
      },
      {
        id: "nav-activity",
        group: "Pages",
        title: "Activity Log",
        subtitle: "Chronological extraction timeline",
        icon: <Activity size={15} className="text-emerald-400" />,
        onSelect: () => go("/dashboard/activity"),
      },
      {
        id: "nav-settings",
        group: "Pages",
        title: "Settings, Local Vault & LoRA Studio",
        subtitle: "Encryption keys, drafts, WhatsApp & LoRA dataset",
        icon: <Settings size={15} className="text-slate-300" />,
        onSelect: () => go("/dashboard/settings"),
      },
    ];

    const actions: CommandItem[] = [
      {
        id: "act-sync",
        group: "Quick Actions",
        title: "Sync Encrypted Local Vault Now",
        subtitle: "Decrypt pending relay items into browser IndexedDB",
        icon: <RefreshCw size={15} className="text-emerald-400" />,
        onSelect: () => void handleQuickSync(),
      },
      {
        id: "act-vault",
        group: "Quick Actions",
        title: "Configure RSA-2048 Local-First Vault",
        subtitle: "Manage keys or download recovery backup",
        icon: <Lock size={15} className="text-emerald-400" />,
        onSelect: () => go("/dashboard/settings"),
      },
    ];

    const taskItems: CommandItem[] = tasks.map((t) => ({
      id: `task-${t.id}`,
      group: "Tasks",
      title: t.title || t.description,
      subtitle: `${t.status.toUpperCase()}${t.due_date ? ` · Due ${t.due_date}` : ""}`,
      icon: <CheckSquare size={14} className="text-amber-400" />,
      onSelect: () => go("/dashboard/tasks"),
    }));

    const memItems: CommandItem[] = memories.map((m) => ({
      id: `mem-${m.id}`,
      group: "Memories",
      title: m.text.replace(/^\[[A-Z_]+\]\s*/, "").slice(0, 90),
      subtitle: `Source: ${m.source || "chat"}`,
      icon: <Brain size={14} className="text-indigo-400" />,
      onSelect: () => go("/dashboard/memory"),
    }));

    return [...nav, ...actions, ...taskItems, ...memItems];
  }, [go, handleQuickSync, tasks, memories]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      // Show pages + quick actions + top 3 tasks by default
      return allItems
        .filter((i) => i.group === "Pages" || i.group === "Quick Actions")
        .concat(allItems.filter((i) => i.group === "Tasks").slice(0, 3));
    }
    return allItems
      .filter(
        (i) =>
          i.title.toLowerCase().includes(q) ||
          (i.subtitle ?? "").toLowerCase().includes(q) ||
          i.group.toLowerCase().includes(q)
      )
      .slice(0, 14);
  }, [allItems, query]);



  const handleListKey = (e: React.KeyboardEvent) => {
    if (!filtered.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filtered.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      filtered[activeIndex]?.onSelect();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-black/70 backdrop-blur-md"
          onClick={() => setOpen(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handleListKey}
            className="w-full max-w-xl rounded-2xl overflow-hidden aurora-panel border border-white/15 shadow-2xl"
          >
            <div className="h-[1px] w-full bg-gradient-to-r from-transparent via-indigo-400/50 to-transparent" />

            {/* Search input */}
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-white/10">
              <Search size={16} className="text-indigo-400 shrink-0" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => { setQuery(e.target.value); setActiveIndex(0); }}
                placeholder="Search pages, tasks, memories, or run an action..."
                className="flex-1 bg-transparent text-sm text-white placeholder-slate-500 outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => { setQuery(""); setActiveIndex(0); }}
                  className="p-1 text-slate-500 hover:text-white"
                >
                  <X size={14} />
                </button>
              )}
              <kbd className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/[0.06] border border-white/10 text-slate-400">
                ESC
              </kbd>
            </div>

            {syncNotice && (
              <div className="px-4 py-2 bg-emerald-500/10 border-b border-emerald-500/20 text-xs font-mono text-emerald-300">
                {syncNotice}
              </div>
            )}

            {/* Results */}
            <div className="max-h-[380px] overflow-y-auto p-2 space-y-1">
              {filtered.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  No matches for &ldquo;{query}&rdquo;
                </div>
              ) : (
                filtered.map((item, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={item.onSelect}
                      className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-left transition-colors ${
                        isActive
                          ? "bg-white/[0.09] text-white"
                          : "text-slate-300 hover:bg-white/[0.05]"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-[#06070A] border border-white/10 flex items-center justify-center shrink-0">
                          {item.icon}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white truncate">
                            {item.title}
                          </p>
                          {item.subtitle && (
                            <p className="text-[11px] text-slate-400 truncate">
                              {item.subtitle}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                          {item.group}
                        </span>
                        {isActive && (
                          <ArrowRight size={13} className="text-indigo-400" />
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer hint */}
            <div className="px-4 py-2.5 border-t border-white/10 bg-[#06070A]/60 flex items-center justify-between text-[11px] font-mono text-slate-500">
              <span>↑↓ Navigate · ↵ Open</span>
              <span className="text-emerald-400/90">Obsidian Command</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
