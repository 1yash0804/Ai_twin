"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { FadeUp } from "@/components/animation/MotionWrappers";
import {
  Download,
  Plus,
  X,
  CheckCircle2,
  Clock,
  AlertCircle,
  CalendarPlus,
  Zap,
  Trash2,
  Check,
  Lock,
  Search,
  Kanban,
  Table2,
  RotateCcw,
} from "lucide-react";
import {
  fetchMeTasks,
  createTask,
  updateTask,
  deleteTask,
  type Task,
  type TaskCreatePayload,
} from "@/lib/api";
import { getToken } from "@/lib/auth";
import { useDebounce } from "@/lib/useDebounce";
import {
  getLocalTasks,
  updateLocalTask,
  deleteLocalTask,
  syncVaultFromServer,
} from "@/lib/vault";

const PRIORITY = {
  high: {
    pill: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    dot: "bg-rose-400",
    label: "High",
  },
  medium: {
    pill: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    dot: "bg-amber-400",
    label: "Medium",
  },
  low: {
    pill: "bg-white/[0.05] text-slate-300 border-white/10",
    dot: "bg-slate-400",
    label: "Low",
  },
} as const;

const SOURCE = {
  telegram: "bg-sky-500/10 text-sky-300 border-sky-500/25",
  whatsapp: "bg-emerald-500/10 text-emerald-300 border-emerald-500/25",
  manual: "bg-indigo-500/10 text-indigo-300 border-indigo-500/25",
  chat: "bg-violet-500/10 text-violet-300 border-violet-500/25",
};

const STATUS = {
  pending: {
    pill: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    icon: <Clock size={11} />,
    label: "Pending",
  },
  needs_review: {
    pill: "bg-indigo-500/15 text-indigo-300 border-indigo-400/30",
    icon: <AlertCircle size={11} />,
    label: "Needs Review",
  },
  done: {
    pill: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    icon: <CheckCircle2 size={11} />,
    label: "Done",
  },
};

function ConfidenceBar({ score }: { score: number }) {
  const pct = Math.round(score * 100);
  const color =
    pct >= 80
      ? "bg-emerald-400"
      : pct >= 55
      ? "bg-amber-400"
      : "bg-rose-400";
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex-1 h-1.5 bg-white/[0.07] rounded-full overflow-hidden max-w-[64px]">
        <div
          className={`h-full rounded-full ${color} transition-all duration-500`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-[10px] font-mono text-slate-400 tabular-nums">
        {pct}%
      </span>
    </div>
  );
}

function SkeletonRow() {
  return (
    <tr className="border-b border-white/[0.06]">
      {[...Array(7)].map((_, i) => (
        <td key={i} className="px-6 py-5">
          <div
            className="h-4 bg-white/[0.06] rounded animate-pulse"
            style={{ width: `${40 + i * 8}%` }}
          />
        </td>
      ))}
    </tr>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-[10px] font-mono uppercase tracking-widest text-slate-400">
        {label}
      </label>
      {children}
    </div>
  );
}

function buildGoogleCalendarUrl(task: Task): string {
  const title = encodeURIComponent(task.title ?? task.description.slice(0, 60));
  const details = encodeURIComponent(
    `${task.description}\n\nExtracted by TwinLabs (${Math.round(
      task.confidence_score * 100
    )}% confidence)`
  );
  let datesParam = "";
  if (task.due_date) {
    const isoMatch = task.due_date.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
      const compact = `${isoMatch[1]}${isoMatch[2]}${isoMatch[3]}`;
      datesParam = `&dates=${compact}/${compact}`;
    }
  }
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&details=${details}${datesParam}`;
}

const inputCls =
  "w-full rounded-xl px-4 py-3 text-sm outline-none border transition-colors bg-[#06070A] border-white/10 text-white placeholder-slate-500 focus:border-indigo-400/60";

export default function TasksPage() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [viewMode, setViewMode] = useState<"kanban" | "table">("kanban");
  const [filter, setFilter] = useState<
    "all" | "needs_review" | "pending" | "done"
  >("all");
  const [priorityFilter, setPriorityFilter] = useState<
    "all" | "high" | "medium" | "low"
  >("all");
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearch = useDebounce(searchQuery, 200);

  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newPriority, setNewPriority] = useState<"low" | "medium" | "high">(
    "medium"
  );
  const [newDueDate, setNewDueDate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const loadTasks = async () => {
    setLoading(true);
    setError(null);
    try {
      const token = getToken();
      if (!token) throw new Error("Not authenticated");
      await syncVaultFromServer(token).catch(() => null);
      const [serverTasks, localTasks] = await Promise.all([
        fetchMeTasks(token),
        getLocalTasks(),
      ]);
      const merged = [...localTasks, ...serverTasks].sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
      setTasks(merged);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load tasks");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTasks();
  }, []);

  const handleSetStatus = async (task: Task, nextStatus: string) => {
    const previous = tasks;
    // Optimistic UI update — rollback automatically if the request fails
    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t))
    );
    try {
      if (task.id < 0) {
        await updateLocalTask(task.id, { status: nextStatus });
      } else {
        const token = getToken();
        if (!token) throw new Error("Not authenticated");
        const updated = await updateTask(token, task.id, {
          status: nextStatus,
        });
        setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
      }
    } catch (err) {
      setTasks(previous);
      setError(err instanceof Error ? err.message : "Failed to update task");
    }
  };

  const handleToggleStatus = (task: Task) => {
    const nextStatus =
      task.status === "needs_review"
        ? "pending"
        : task.status === "done"
        ? "pending"
        : "done";
    void handleSetStatus(task, nextStatus);
  };

  const handleDeleteTask = async (task: Task) => {
    const previous = tasks;
    // Optimistic UI removal — restore snapshot if deletion fails
    setTasks((prev) => prev.filter((t) => t.id !== task.id));
    try {
      if (task.id < 0) {
        await deleteLocalTask(task.id);
      } else {
        const token = getToken();
        if (!token) throw new Error("Not authenticated");
        await deleteTask(token, task.id);
      }
    } catch (err) {
      setTasks(previous);
      setError(err instanceof Error ? err.message : "Failed to delete task");
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitting(true);
    try {
      const token = getToken();
      if (!token) throw new Error("Not authenticated");
      const payload: TaskCreatePayload = {
        title: newTitle,
        description: newDescription,
        priority: newPriority,
        due_date: newDueDate || null,
      };
      const created = await createTask(token, payload);
      setTasks((prev) => [created, ...prev]);
      setShowModal(false);
      setNewTitle("");
      setNewDescription("");
      setNewPriority("medium");
      setNewDueDate("");
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Failed to create task"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportTasks = () => {
    const blob = new Blob([JSON.stringify(tasks, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `twinlabs-tasks-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const baseFiltered = tasks.filter((t) => {
    const matchesPriority =
      priorityFilter === "all" ? true : t.priority === priorityFilter;
    const q = debouncedSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (t.title ?? "").toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q) ||
      (t.source ?? "").toLowerCase().includes(q);
    return matchesPriority && matchesSearch;
  });

  const shown = baseFiltered.filter((t) =>
    filter === "all" ? true : t.status === filter
  );

  const reviewCount = tasks.filter((t) => t.status === "needs_review").length;
  const pendingCount = tasks.filter((t) => t.status === "pending").length;
  const doneCount = tasks.filter((t) => t.status === "done").length;

  const kanbanColumns: Array<{
    key: "needs_review" | "pending" | "done";
    title: string;
    accent: string;
    dot: string;
    items: Task[];
  }> = [
    {
      key: "needs_review",
      title: "Needs Review",
      accent: "border-t-indigo-400",
      dot: "bg-indigo-400",
      items: baseFiltered.filter((t) => t.status === "needs_review"),
    },
    {
      key: "pending",
      title: "Active Commitments",
      accent: "border-t-amber-400",
      dot: "bg-amber-400",
      items: baseFiltered.filter((t) => t.status === "pending"),
    },
    {
      key: "done",
      title: "Completed",
      accent: "border-t-emerald-400",
      dot: "bg-emerald-400",
      items: baseFiltered.filter((t) => t.status === "done"),
    },
  ];

  return (
    <div className="min-h-full p-6 lg:p-8 space-y-7">
      {/* Header */}
      <FadeUp>
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-white">
              Commitments
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Tasks and deadlines extracted from your Telegram &amp; WhatsApp
              conversations.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Kanban vs Table toggle */}
            <div className="inline-flex p-1 rounded-xl bg-[#0B0D13] border border-white/10">
              <button
                type="button"
                onClick={() => setViewMode("kanban")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  viewMode === "kanban"
                    ? "bg-white text-[#06070A]"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Kanban size={13} />
                Kanban
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  viewMode === "table"
                    ? "bg-white text-[#06070A]"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Table2 size={13} />
                Table
              </button>
            </div>

            <button
              type="button"
              onClick={handleExportTasks}
              title="Export tasks as JSON"
              className="p-2.5 rounded-xl aurora-card text-slate-400 hover:text-white"
            >
              <Download size={16} />
            </button>
            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-white text-[#06070A] hover:bg-slate-200 transition-colors"
            >
              <Plus size={15} />
              Add Task
            </button>
          </div>
        </div>
      </FadeUp>

      {/* Filter Strip + Search */}
      <FadeUp delay={0.05}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {viewMode === "table" ? (
            <div className="flex items-center gap-2 flex-wrap">
              {[
                { id: "all", label: "All tasks", count: tasks.length },
                { id: "needs_review", label: "Needs Review", count: reviewCount },
                { id: "pending", label: "Pending", count: pendingCount },
                { id: "done", label: "Done", count: doneCount },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id as typeof filter)}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                    filter === tab.id
                      ? "bg-white text-[#06070A] border-white"
                      : "bg-[#0B0D13] border-white/10 text-slate-400 hover:text-white"
                  }`}
                >
                  {tab.label}
                  <span
                    className={`text-[11px] font-mono px-1.5 py-0.5 rounded-md ${
                      filter === tab.id
                        ? "bg-black/15 text-[#06070A]"
                        : "bg-white/[0.06] text-slate-400"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-4 text-xs font-mono text-slate-400">
              <span>Total: {tasks.length}</span>
              <span className="text-amber-400">Open: {pendingCount}</span>
              <span className="text-emerald-400">Done: {doneCount}</span>
            </div>
          )}

          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-white/10 bg-[#0B0D13] focus-within:border-indigo-400/60 transition-colors">
              <Search size={14} className="text-slate-500 shrink-0" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search commitments..."
                className="bg-transparent outline-none text-xs text-white placeholder-slate-500 w-44"
              />
              {searchQuery && (
                <button type="button" onClick={() => setSearchQuery("")}>
                  <X size={12} className="text-slate-500 hover:text-white" />
                </button>
              )}
            </div>
            <select
              value={priorityFilter}
              onChange={(e) =>
                setPriorityFilter(e.target.value as typeof priorityFilter)
              }
              className="px-3 py-2 rounded-xl text-xs font-medium border border-white/10 bg-[#0B0D13] text-slate-300 outline-none focus:border-indigo-400/60"
            >
              <option value="all">All priorities</option>
              <option value="high">High priority</option>
              <option value="medium">Medium priority</option>
              <option value="low">Low priority</option>
            </select>
          </div>
        </div>
      </FadeUp>

      {error && (
        <div className="flex items-center gap-2 text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-4 py-3">
          <AlertCircle size={14} /> {error}
        </div>
      )}

      {/* VIEW 1: KANBAN BOARD */}
      {viewMode === "kanban" && (
        <FadeUp delay={0.08}>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {kanbanColumns.map((col) => (
              <div
                key={col.key}
                className={`rounded-2xl aurora-panel border-t-2 ${col.accent} flex flex-col overflow-hidden min-h-[420px]`}
              >
                <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between bg-[#06070A]/40">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${col.dot}`} />
                    <h3 className="text-sm font-semibold text-white">
                      {col.title}
                    </h3>
                  </div>
                  <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-white/[0.06] text-slate-300">
                    {col.items.length}
                  </span>
                </div>

                <div className="p-3.5 space-y-3 flex-1 overflow-y-auto max-h-[560px]">
                  {loading &&
                    [...Array(2)].map((_, i) => (
                      <div
                        key={i}
                        className="h-28 rounded-xl bg-white/[0.04] animate-pulse"
                      />
                    ))}

                  {!loading && col.items.length === 0 && (
                    <div className="py-14 text-center text-xs text-slate-500">
                      No tasks in {col.title.toLowerCase()}
                    </div>
                  )}

                  {!loading &&
                    col.items.map((task) => {
                      const src = (task.source ?? "manual").toLowerCase();
                      const prio =
                        PRIORITY[task.priority as keyof typeof PRIORITY] ??
                        PRIORITY.medium;
                      const srcCls =
                        SOURCE[src as keyof typeof SOURCE] ?? SOURCE.manual;

                      return (
                        <div
                          key={task.id}
                          className="rounded-xl aurora-card p-4 space-y-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span
                              className={`px-2 py-0.5 rounded border text-[9px] font-mono uppercase tracking-wider ${srcCls}`}
                            >
                              {src}
                            </span>
                            <span
                              className={`flex items-center gap-1 px-2 py-0.5 rounded border text-[9px] font-mono uppercase ${prio.pill}`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${prio.dot}`}
                              />
                              {prio.label}
                            </span>
                          </div>

                          <div>
                            <p
                              className={`text-sm font-semibold leading-snug ${
                                task.status === "done"
                                  ? "line-through text-slate-500"
                                  : "text-white"
                              }`}
                            >
                              {task.title ?? task.description}
                            </p>
                            {task.title && task.description && (
                              <p className="text-xs text-slate-400 mt-1 line-clamp-2">
                                {task.description}
                              </p>
                            )}
                          </div>

                          {task.source !== "manual" && (
                            <ConfidenceBar score={task.confidence_score} />
                          )}

                          <div className="flex items-center justify-between pt-2.5 border-t border-white/[0.07]">
                            <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400">
                              {task.id < 0 && (
                                <span className="inline-flex items-center gap-1 text-emerald-400">
                                  <Lock size={10} /> Vault
                                </span>
                              )}
                              {task.due_date && (
                                <span className="inline-flex items-center gap-1 text-amber-300">
                                  <Clock size={10} /> {task.due_date}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1">
                              {task.status === "needs_review" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleSetStatus(task, "pending")
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/30 text-[10px] font-mono font-semibold text-indigo-200"
                                >
                                  Approve
                                </button>
                              )}
                              {task.status === "pending" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleSetStatus(task, "done")
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-[10px] font-mono font-semibold text-emerald-300"
                                >
                                  <Check size={11} /> Done
                                </button>
                              )}
                              {task.status === "done" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleSetStatus(task, "pending")
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] text-[10px] font-mono text-slate-300"
                                  title="Reopen"
                                >
                                  <RotateCcw size={10} /> Reopen
                                </button>
                              )}
                              {task.due_date && (
                                <a
                                  href={buildGoogleCalendarUrl(task)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-sky-400 hover:bg-sky-500/10 transition-colors"
                                  title="Add to Google Calendar"
                                >
                                  <CalendarPlus size={12} />
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleDeleteTask(task)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                                title="Delete"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>
        </FadeUp>
      )}

      {/* VIEW 2: TABLE */}
      {viewMode === "table" && (
        <FadeUp delay={0.08}>
          <div className="rounded-2xl overflow-hidden aurora-panel">
            <div className="px-6 py-3.5 border-b border-white/10 bg-[#06070A]/40 flex items-center justify-between">
              <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-slate-400">
                {shown.length} {filter === "all" ? "total" : filter}
              </span>
            </div>

            {loading && (
              <table className="w-full">
                <tbody>
                  {[...Array(5)].map((_, i) => (
                    <SkeletonRow key={i} />
                  ))}
                </tbody>
              </table>
            )}

            {!loading && tasks.length === 0 && (
              <div className="py-20 text-center space-y-2">
                <Zap size={20} className="text-amber-400/60 mx-auto" />
                <p className="text-sm font-medium text-slate-300">
                  No commitments yet
                </p>
                <p className="text-xs text-slate-500">
                  Create one manually or connect Telegram/WhatsApp to extract
                  automatically.
                </p>
              </div>
            )}

            {!loading && shown.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-white/10">
                      {[
                        "Task",
                        "Source",
                        "Due Date",
                        "Priority",
                        "Confidence",
                        "Status",
                        "",
                      ].map((h) => (
                        <th
                          key={h}
                          className="px-6 py-3.5 text-[10px] font-mono uppercase tracking-[0.18em] text-slate-400"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {shown.map((task) => {
                      const src = (task.source ?? "manual").toLowerCase();
                      const prio =
                        PRIORITY[task.priority as keyof typeof PRIORITY] ??
                        PRIORITY.medium;
                      const stat =
                        STATUS[task.status as keyof typeof STATUS] ??
                        STATUS.pending;
                      const srcCls =
                        SOURCE[src as keyof typeof SOURCE] ?? SOURCE.manual;

                      return (
                        <tr
                          key={task.id}
                          className="group hover:bg-white/[0.03] transition-colors"
                        >
                          <td className="px-6 py-4 max-w-xs">
                            <p
                              className={`text-sm font-medium leading-snug ${
                                task.status === "done"
                                  ? "line-through text-slate-500"
                                  : "text-white"
                              }`}
                            >
                              {task.title ?? task.description}
                            </p>
                            {task.title && task.description && (
                              <p className="text-xs text-slate-400 mt-1 line-clamp-1">
                                {task.description}
                              </p>
                            )}
                            <span className="inline-flex items-center gap-1 mt-1.5 text-[9px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-white/[0.05] text-slate-400">
                              {task.id < 0 ? (
                                <>
                                  <Lock size={9} className="text-emerald-400" />{" "}
                                  Local Vault
                                </>
                              ) : (
                                `#${task.id}`
                              )}
                            </span>
                          </td>

                          <td className="px-6 py-4">
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[9px] font-mono uppercase tracking-wider ${srcCls}`}
                            >
                              {src}
                            </span>
                          </td>

                          <td className="px-6 py-4">
                            <span className="text-xs font-mono text-slate-300">
                              {task.due_date ?? (
                                <span className="text-slate-600">—</span>
                              )}
                            </span>
                          </td>

                          <td className="px-6 py-4">
                            <span
                              className={`flex items-center gap-1.5 w-fit px-2.5 py-1 rounded-md border text-[10px] font-mono uppercase tracking-wider ${prio.pill}`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${prio.dot}`}
                              />
                              {prio.label}
                            </span>
                          </td>

                          <td className="px-6 py-4">
                            {task.source === "manual" ? (
                              <span className="text-[10px] font-mono text-slate-600">
                                —
                              </span>
                            ) : (
                              <ConfidenceBar score={task.confidence_score} />
                            )}
                          </td>

                          <td className="px-6 py-4">
                            <span
                              className={`flex items-center gap-1.5 w-fit px-2.5 py-1 rounded-md border text-[10px] font-mono uppercase tracking-wider ${stat.pill}`}
                            >
                              {stat.icon}
                              {stat.label}
                            </span>
                          </td>

                          <td className="px-6 py-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleToggleStatus(task)}
                                title={
                                  task.status === "needs_review"
                                    ? "Approve task"
                                    : task.status === "done"
                                    ? "Reopen task"
                                    : "Mark done"
                                }
                                className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-400 hover:bg-emerald-500/10 transition-colors"
                              >
                                <Check size={15} strokeWidth={2.5} />
                              </button>
                              {task.due_date && (
                                <a
                                  href={buildGoogleCalendarUrl(task)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Add to Google Calendar"
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-sky-400 hover:bg-sky-500/10 transition-colors"
                                >
                                  <CalendarPlus size={14} strokeWidth={2.2} />
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleDeleteTask(task)}
                                title="Delete task"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                              >
                                <Trash2 size={14} strokeWidth={2.2} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </FadeUp>
      )}

      {/* Add Task Modal */}
      <AnimatePresence>
        {showModal && (
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/75 backdrop-blur-md"
            onClick={() => setShowModal(false)}
          >
            <motion.div
              key="modal"
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl aurora-panel border border-white/15 p-6 space-y-5 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-white">
                  New Commitment
                </h2>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleCreate} className="space-y-4">
                <Field label="Title">
                  <input
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="e.g. Send revised seed deck to Riya"
                    className={inputCls}
                  />
                </Field>

                <Field label="Description">
                  <textarea
                    required
                    rows={3}
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder="Context or deliverable details..."
                    className={inputCls}
                  />
                </Field>

                <div className="grid grid-cols-2 gap-3">
                  <Field label="Priority">
                    <select
                      value={newPriority}
                      onChange={(e) =>
                        setNewPriority(
                          e.target.value as "low" | "medium" | "high"
                        )
                      }
                      className={inputCls}
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </select>
                  </Field>
                  <Field label="Due Date">
                    <input
                      value={newDueDate}
                      onChange={(e) => setNewDueDate(e.target.value)}
                      placeholder="Fri 5:00 PM"
                      className={inputCls}
                    />
                  </Field>
                </div>

                {submitError && (
                  <p className="text-xs text-rose-400">{submitError}</p>
                )}

                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-white/[0.06] hover:bg-white/[0.1] text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-white text-[#06070A] hover:bg-slate-200 disabled:opacity-50"
                  >
                    {submitting ? "Creating..." : "Create Task"}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
