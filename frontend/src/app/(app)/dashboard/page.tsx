"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Circle, Plus, RefreshCw, Send, Sparkles, ChevronDown, Clock3 } from "lucide-react";
import { fetchMeTasks, fetchMeMemories, updateTask, type Task, type Memory } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { getLocalMemories, getLocalTasks, syncVaultFromServer, updateLocalTask } from "@/lib/vault";


const link = "inline-flex items-center gap-2 text-sm font-medium text-sky-800 hover:text-slate-950";
const recent = (a: { created_at: string }, b: { created_at: string }) =>
  Date.parse(b.created_at) - Date.parse(a.created_at);

// Share only in-flight work during repeated mounts. Never persist private rows.
function loadHome(token: string) {
  const tasks = fetchMeTasks(token);
  const vault = syncVaultFromServer(token).catch(() => null);
  const localTasks = vault.then(() => getLocalTasks());
  return { tasks, localTasks };
}

export default function Home() {
  const [tab, setTab] = useState<"tasks" | "notes">("tasks");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [notes, setNotes] = useState<Memory[]>([]);
  const [vaultBusy, setVaultBusy] = useState(true);
  const [notesBusy, setNotesBusy] = useState(true);
  const [notesError, setNotesError] = useState(false);
  const active = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState<number | null>(null);
  const [undo, setUndo] = useState<Task | null>(null);
  const [error, setError] = useState("");
  const [date, setDate] = useState("");

  const pending = useRef<ReturnType<typeof loadHome> | null>(null);
  const reload = useCallback(() => {
    const token = getToken();
    if (!token) return;
    setBusy(true);
    setError("");

    setVaultBusy(true);
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    const current = () => !controller.signal.aborted && token === getToken();
    const request = pending.current ??= loadHome(token);
    const { tasks, localTasks } = request;

    // Display remote rows immediately even if the encrypted vault is still syncing.
    void tasks.then(rows => {
      if (current()) {
        setTasks(prev => [...prev.filter(t => t.id < 0), ...rows].sort(recent));
        setBusy(false);
      }
    }, () => {
      if (current()) {
        setError("Could not load online tasks. Refresh to retry.");
        setBusy(false);
      }
    });
    void localTasks.then(rows => {
      if (current()) {
        setTasks(prev => [...rows, ...prev.filter(t => t.id >= 0)].sort(recent));
        setVaultBusy(false);
      }
    });
    void Promise.allSettled([tasks, localTasks]).then(() => {
      if (pending.current === request) pending.current = null;
    });
  }, []);

  useEffect(() => {
    setDate(new Date().toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long"}));
    reload();
    return () => { active.current?.abort(); };
  }, [reload]);

  useEffect(() => {
    if (tab !== "notes" || vaultBusy) return;
    const token = getToken();
    if (!token) return;
    let cancelled = false;
    void Promise.allSettled([fetchMeMemories(token, 3), getLocalMemories()]).then(([remote, local]) => {
      if (cancelled || token !== getToken()) return;
      const saved = local.status === "fulfilled" ? local.value : [];
      const online = remote.status === "fulfilled" ? remote.value : [];
      setNotes([...saved, ...online].sort(recent).slice(0, 3));
      setNotesError(remote.status === "rejected" || local.status === "rejected");
      setNotesBusy(false);
    });
    return () => { cancelled = true; };
  }, [tab, vaultBusy]);

  useEffect(() => {
    if (saving !== null || busy || vaultBusy) return;
    const refresh = () => {
      if (!document.hidden) reload();
    };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [saving, busy, vaultBusy, reload]);

  async function change(task: Task, restore = false) {
    const token = getToken();
    if (!token || saving !== null) return;
    setSaving(task.id);
    setError("");
    const status = restore ? task.status : "done";
    try {
      if (task.id < 0) await updateLocalTask(task.id, { status });
      else await updateTask(token, task.id, { status });
      setTasks(prev => prev.map(t => t.id === task.id ? {...t,status} : t));
      setUndo(restore ? null : task);
    } catch { setError("Could not save that change. Please try again."); }
    finally { setSaving(null); }
  }

  const open = tasks.filter(t => t.status !== "done");
  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-9 py-7 sm:py-12 space-y-7">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <p className="text-sm text-slate-600 mb-1">{date}</p>
          <h1 className="text-4xl font-semibold tracking-tight">Inbox</h1>
        </div>
        <div className="flex items-center gap-3">
          <button aria-label="Refresh dashboard" title="Refresh" disabled={busy || vaultBusy || saving !== null} onClick={reload}
            className="p-3 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100">
            <RefreshCw size={16} className={busy ? "animate-spin" : ""}/>
          </button>
          <Link href="/dashboard/tasks#new" className="flex items-center gap-2 rounded-full px-5 py-3 sky-action text-sm font-semibold">
            <Plus size={17}/> Add task
          </Link>
        </div>
      </div>
      {error && <p role="alert" className="text-rose-800">{error}</p>}
      {!busy && !vaultBusy && !tasks.length && !error && (
        <section className="bg-sky-50 border border-sky-100 rounded-2xl p-6">
          <h2 className="font-semibold text-xl">Capture your first task</h2>
          <p className="my-3 leading-relaxed text-slate-700">Choose a chat in Connections. Then send a message like &ldquo;I will send the report tomorrow by 5 PM&rdquo; in that chat. Come back here to check the deadline.</p>
          <Link href="/dashboard/telegram" className={link}><Send size={16}/> Choose a chat <ArrowRight size={15}/></Link>
        </section>
      )}
      <section aria-label="Recent items">
        <div className="flex items-center gap-5 border-b border-slate-200">
          {(["tasks","notes"] as const).map(key => (
            <button key={key} aria-pressed={tab===key} onClick={()=>setTab(key)}
              className={"pb-3 border-b-2 text-sm font-medium "+(key===tab ? "text-slate-950 border-black" : "text-slate-600 hover:text-slate-950 border-transparent")}>
              {key==="tasks" ? "Open tasks" : "Recent memories"}
              {key==="tasks" && !busy && <span className="ml-2 text-xs text-sky-800 bg-sky-100 px-2 py-0.5 rounded-full">{open.length}</span>}
            </button>
          ))}
        </div>
        {tab === "tasks" ? (
          <>
            {undo && <div role="status" className="flex justify-between bg-emerald-400/10 p-4 text-sm text-emerald-800">Task completed
              <button disabled={saving !== null || busy || (vaultBusy && undo.id < 0)} className="underline" onClick={()=>change(undo,true)}>Undo</button>
            </div>}
            {(busy || vaultBusy) && !tasks.length ? <p className="py-6 text-slate-600">Loading tasks...</p> :
             !error && !open.length ? <p className="py-7 text-slate-600">{tasks.length ? "All caught up. Completed tasks are in Tasks." : "New tasks will appear here."}</p> :
             open.slice(0, 8).map(t=> (
              <article key={t.id} className="flex items-start gap-2 sm:gap-3 py-5 border-b border-slate-200">
                {t.status === "needs_review" ?
                  <Link href="/dashboard/tasks" className="mt-1 text-xs rounded-full bg-amber-200/10 text-amber-800 px-2 py-1">Review</Link> :
                  <button disabled={saving !== null || busy || (vaultBusy && t.id < 0)} onClick={()=>change(t)} title="Mark done"
                    aria-label={"Complete " + (t.title || t.description)} className="p-2 -ml-2 text-slate-600 hover:text-emerald-800">
                    {saving === t.id ? <Check size={20}/> : <Circle size={20}/>}
                  </button>}
                <div className="flex-1 min-w-0 pt-1">
                  <div className="flex flex-wrap justify-between gap-2">
                    <h2 className="font-medium break-words min-w-0">{t.title || t.description}</h2>
                    {t.due_date && <span className="flex gap-1.5 items-center text-sm text-amber-800"><Clock3 size={14}/>{t.due_date}</span>}
                  </div>
                  <div className="mt-1 text-sm text-slate-600">
                    {t.title && t.description && t.title !== t.description ?
                      <details className="group"><summary className="cursor-pointer list-none flex items-center gap-2 hover:text-slate-950">
                        <span className="capitalize">{t.source || "Task"}</span> &middot; Details <ChevronDown size={14} className="group-open:rotate-180"/>
                      </summary><p className="text-slate-700 mt-2 break-words">{t.description}</p></details>
                      : <span className="capitalize">{t.source || "Task"}</span>}
                  </div>
                </div>
              </article>
            ))}
            <Link href="/dashboard/tasks" className={link+" mt-5"}>All tasks <ArrowRight size={15}/></Link>
          </>
        ) : (
          <>
            {notes.map(n=><article key={n.id} className="py-5 border-b border-slate-200">
              <p className="break-words leading-relaxed">{n.text.replace(/^\[[A-Z_ ]+\]\s*/, "")}</p>
              <p className="text-sm capitalize text-slate-600 mt-2">{n.source}</p>
            </article>)}
            {notesBusy && !notes.length && <p className="pt-4">Loading memories...</p>}
            {notesError && <p className="pt-4">Some memories could not load.</p>}
            {!notesBusy && !notesError && !notes.length && <p className="pt-4 text-slate-600">Details saved from your chats will appear here.</p>}
            <Link href="/dashboard/memory" className={link+" mt-5"}>All memories <ArrowRight size={15}/></Link>
          </>
        )}
      </section>
      <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
        <Link href="/dashboard/twin" className="flex items-center gap-2 rounded-full px-5 py-3 text-sm bg-sky-100 text-sky-800 hover:bg-sky-200">
          <Sparkles size={16}/> Ask Twin about your chats
        </Link>
        <Link href="/dashboard/telegram" className="flex items-center gap-2 text-sm text-slate-700 hover:text-slate-950">
          <Send size={16}/> Manage chats
        </Link>
      </div>
    </div>
  );
}
