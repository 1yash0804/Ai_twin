"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Check, Circle, Plus, RefreshCw, Send, Sparkles } from "lucide-react";
import { fetchMeTasks, fetchMeMemories, fetchMeProfile, updateTask, type Task, type Memory } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { getLocalMemories, getLocalTasks, syncVaultFromServer, updateLocalTask } from "@/lib/vault";

const panel = "rounded-2xl border border-white/10 bg-[#10131c] overflow-hidden";
const link = "inline-flex items-center gap-2 text-sm font-medium text-indigo-300 hover:text-white";
const recent = (a: { created_at: string }, b: { created_at: string }) =>
  Date.parse(b.created_at) - Date.parse(a.created_at);

export default function Home() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [notes, setNotes] = useState<Memory[]>([]);
  const [linked, setLinked] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState<number | null>(null);
  const [undo, setUndo] = useState<Task | null>(null);
  const [error, setError] = useState("");
  const [date, setDate] = useState("");

  const reload = useCallback(async () => {
    const token = getToken();
    if (!token) return;
    setBusy(true);
    setError("");
    try {
      await syncVaultFromServer(token).catch(() => null);
      const [remote, local, memories, saved, profile] = await Promise.all([
        fetchMeTasks(token), getLocalTasks(), fetchMeMemories(token), getLocalMemories(),
        fetchMeProfile(token).catch(() => null)
      ]);
      setTasks([...local, ...remote].sort(recent));
      setNotes([...saved, ...memories].sort(recent).slice(0, 3));
      setLinked(profile?.telegram_connected ?? null);
    } catch {
      setError("Could not refresh your workspace. Try the refresh button above.");
    } finally { setBusy(false); }
  }, []);

  useEffect(() => {
    setDate(new Date().toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long"}));
    void reload();
  }, [reload]);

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
    <div className="mx-auto max-w-6xl p-4 sm:p-8 lg:py-10 space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <p className="text-sm text-slate-400 mb-1">{date}</p>
          <h1 className="text-3xl font-semibold tracking-tight">Home</h1>
        </div>
        <div className="flex items-center gap-3">
          <button aria-label="Refresh dashboard" title="Refresh" disabled={busy || saving !== null} onClick={reload}
            className="p-3 rounded-xl border border-white/10 text-slate-300 hover:bg-white/10">
            <RefreshCw size={16} className={busy ? "animate-spin" : ""}/>
          </button>
          <Link href="/dashboard/tasks#new" className="flex items-center gap-2 rounded-xl px-4 py-3 bg-indigo-500 hover:bg-indigo-400 text-sm font-semibold">
            <Plus size={17}/> Add task
          </Link>
        </div>
      </div>
      {error && <p role="alert" className="text-rose-300">{error}</p>}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)] items-start">
        <section className={panel}>
          <div className="flex justify-between items-center p-5 border-b border-white/10">
            <h2 className="font-semibold">Open tasks <span className="ml-1 text-slate-400">{!busy && open.length}</span></h2>
            <Link className={link} href="/dashboard/tasks">View all <ArrowRight size={14}/></Link>
          </div>
          {undo && <div role="status" className="flex justify-between bg-emerald-400/10 p-4 text-sm text-emerald-200">Task completed
            <button disabled={saving !== null || busy} className="underline" onClick={()=>change(undo,true)}>Undo</button>
          </div>}
          {busy ? <p className="p-6 text-slate-400">Loading tasks...</p> : !error && !open.length ?
            <div className="px-6 py-12 text-center">
              <Check className="mx-auto text-emerald-300 mb-3"/>
              <p className="font-medium">No open tasks</p>
              <p className="text-sm text-slate-400 mt-2">Add a task or capture one from a connected chat.</p>
            </div> : open.slice(0,7).map(t=>(
              <div key={t.id} className="flex gap-2 px-3 py-4 border-b last:border-0 border-white/5">
                <button disabled={saving !== null} onClick={()=>change(t)} title="Mark done"
                  aria-label={"Complete " + (t.title || t.description)} className="p-2 self-start text-slate-400 hover:text-emerald-300">
                  <Circle size={19}/>
                </button>
                <div className="min-w-0 pt-1.5">
                  <p className="font-medium break-words">{t.title || t.description}</p>
                  <div className="flex gap-x-4 gap-y-1 flex-wrap text-sm text-slate-400 mt-1">
                    {t.due_date && <span className="text-amber-200">{t.due_date}</span>}
                    <span className="capitalize">{t.source}</span>
                    {t.status === "needs_review" && <Link className={link} href="/dashboard/tasks">Review</Link>}
                  </div>
                </div>
              </div>
            ))}
        </section>
        <div className="space-y-5 min-w-0">
          <Link href="/dashboard/twin" className="block rounded-2xl border border-indigo-400/25 bg-gradient-to-br from-indigo-500/20 to-[#121526] p-5 hover:border-indigo-400">
            <div className="flex items-center gap-2 font-semibold"><Sparkles size={18} className="text-indigo-300"/> Ask Twin <ArrowRight size={16} className="ml-auto"/></div>
            <p className="mt-3 text-sm text-slate-300">What did I promise to finish this week?</p>
          </Link>
          <section className={panel}>
            <h2 className="px-5 pt-5 font-semibold">Recent memories</h2>
            <div className="px-5 divide-y divide-white/10 text-sm leading-6 text-slate-300">
              {notes.map(n=><p key={n.id} className="py-3 break-words line-clamp-3">{n.text.replace(/^\[[A-Z_ ]+\]\s*/, "")}</p>)}
              {!busy && !error && !notes.length && <p className="pt-3">Details saved from your chats will appear here.</p>}
            </div>
            <Link href="/dashboard/memory" className={link+" p-5"}>All memories <ArrowRight size={14}/></Link>
          </section>
          <Link href="/dashboard/telegram" className="flex items-center gap-3 p-4 text-sm text-slate-300 hover:text-white">
            <Send size={17} className="text-sky-300"/>{linked ? "Manage connected chats" : "Telegram & WhatsApp"}<ArrowRight size={15} className="ml-auto"/>
          </Link>
        </div>
      </div>
    </div>
  );
}
