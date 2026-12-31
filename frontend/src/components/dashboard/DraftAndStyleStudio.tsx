"use client";

import { useEffect, useState } from "react";
import { Check, X, Sparkles, Plus, Trash2, Send } from "lucide-react";
import {
  approveDraft,
  createStyleSample,
  deleteStyleSample,
  fetchDrafts,
  fetchStyleSamples,
  rejectDraft,
  type PendingDraftReply,
  type StyleSample,
} from "@/lib/api";
import { getToken } from "@/lib/auth";

export function DraftAndStyleStudio({
  onNotice,
}: {
  onNotice: (type: "ok" | "err", text: string) => void;
}) {
  const [drafts, setDrafts] = useState<PendingDraftReply[]>([]);
  const [edits, setEdits] = useState<Record<number, string>>({});
  const [samples, setSamples] = useState<StyleSample[]>([]);
  const [contextPrompt, setContextPrompt] = useState("");
  const [userReply, setUserReply] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [addingSample, setAddingSample] = useState(false);

  const load = async () => {
    const token = getToken();
    if (!token) return;
    try {
      const [d, s] = await Promise.all([fetchDrafts(token), fetchStyleSamples(token)]);
      setDrafts(d);
      setSamples(s);
    } catch {
      // silent
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleApprove = async (draft: PendingDraftReply) => {
    const token = getToken();
    if (!token) return;
    setBusyId(draft.id);
    try {
      const updated = await approveDraft(token, draft.id, edits[draft.id] ?? draft.draft_reply);
      setDrafts((prev) => prev.map((d) => (d.id === draft.id ? updated : d)));
      await load();
      onNotice("ok", `Sent via ${draft.channel} and saved to your Style-RAG examples.`);
    } catch (err) {
      onNotice("err", err instanceof Error ? err.message : "Failed to send draft");
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (draft: PendingDraftReply) => {
    const token = getToken();
    if (!token) return;
    setBusyId(draft.id);
    try {
      const updated = await rejectDraft(token, draft.id);
      setDrafts((prev) => prev.map((d) => (d.id === draft.id ? updated : d)));
    } catch (err) {
      onNotice("err", err instanceof Error ? err.message : "Failed to reject draft");
    } finally {
      setBusyId(null);
    }
  };

  const handleAddSample = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contextPrompt.trim() || !userReply.trim()) return;
    const token = getToken();
    if (!token) return;
    setAddingSample(true);
    try {
      const created = await createStyleSample(token, {
        context_prompt: contextPrompt,
        user_reply: userReply,
      });
      setSamples((prev) => [created, ...prev]);
      setContextPrompt("");
      setUserReply("");
      onNotice("ok", "Style example added — Style-RAG & LoRA export updated.");
    } catch (err) {
      onNotice("err", err instanceof Error ? err.message : "Failed to add sample");
    } finally {
      setAddingSample(false);
    }
  };

  const handleDeleteSample = async (id: number) => {
    const token = getToken();
    if (!token) return;
    try {
      await deleteStyleSample(token, id);
      setSamples((prev) => prev.filter((s) => s.id !== id));
    } catch {
      // silent
    }
  };

  const pendingDrafts = drafts.filter((d) => d.status === "pending");

  const inputCls =
    "w-full rounded-xl px-3.5 py-2 text-xs font-medium outline-none border bg-[#070708] border-white/10 text-white placeholder-[#71717A] focus:border-white/30";

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Draft-and-Approve Reply Queue */}
      <div className="rounded-2xl border border-white/10 bg-[#0D0F14] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-400 flex items-center justify-center">
              <Send size={18} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">
                Draft-and-Approve Reply Queue
              </h2>
              <p className="text-xs text-[#8E8E93]">
                Review AI replies before they send on Telegram or WhatsApp.
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-md text-[10px] font-mono uppercase bg-amber-500/10 text-amber-300 border border-amber-500/25">
            {pendingDrafts.length} Pending
          </span>
        </div>

        {pendingDrafts.length === 0 ? (
          <p className="text-xs text-[#71717A] py-6 text-center">
            No pending draft replies. When Draft Mode is enabled, replies waiting for your approval appear here.
          </p>
        ) : (
          <div className="space-y-3 max-h-80 overflow-y-auto">
            {pendingDrafts.map((draft) => (
              <div
                key={draft.id}
                className="p-3.5 rounded-xl bg-[#11131A] border border-white/10 space-y-2.5"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-white">
                    {draft.sender_name} · <span className="font-mono uppercase text-emerald-400">{draft.channel}</span>
                  </span>
                </div>
                <p className="text-xs text-[#8E8E93] italic">
                  “{draft.inbound_text}”
                </p>
                <textarea
                  rows={2}
                  value={edits[draft.id] ?? draft.draft_reply}
                  onChange={(e) => setEdits((prev) => ({ ...prev, [draft.id]: e.target.value }))}
                  className={inputCls}
                />
                <div className="flex justify-end gap-2">
                  <button
                    disabled={busyId === draft.id}
                    onClick={() => handleReject(draft)}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/5 border border-white/10 text-[#8E8E93] hover:text-white hover:bg-white/10"
                  >
                    <X size={12} /> Reject
                  </button>
                  <button
                    disabled={busyId === draft.id}
                    onClick={() => handleApprove(draft)}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-[#070708] hover:bg-zinc-200 disabled:opacity-50"
                  >
                    <Check size={12} /> Approve &amp; Send
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Style-RAG & LoRA Training Examples */}
      <div className="rounded-2xl border border-white/10 bg-[#0D0F14] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-400/25 text-indigo-400 flex items-center justify-center">
              <Sparkles size={18} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">
                Style-RAG &amp; LoRA Voice Samples
              </h2>
              <p className="text-xs text-[#8E8E93]">
                Teaches your AI Twin how you talk immediately &amp; feeds your LoRA JSONL dataset.
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-md text-[10px] font-mono uppercase bg-indigo-500/10 text-indigo-300 border border-indigo-400/25">
            {samples.length} Samples
          </span>
        </div>

        <form onSubmit={handleAddSample} className="space-y-2">
          <input
            value={contextPrompt}
            onChange={(e) => setContextPrompt(e.target.value)}
            placeholder="Incoming message (e.g., Can you share the pitch deck by tonight?)"
            className={inputCls}
          />
          <div className="flex gap-2">
            <input
              value={userReply}
              onChange={(e) => setUserReply(e.target.value)}
              placeholder="How you'd reply (e.g., Yep on it, will drop the link by 9pm!)"
              className={inputCls}
            />
            <button
              type="submit"
              disabled={addingSample}
              className="flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white text-[#070708] hover:bg-zinc-200 shrink-0 disabled:opacity-50"
            >
              <Plus size={13} /> Add
            </button>
          </div>
        </form>

        <div className="space-y-2 max-h-56 overflow-y-auto">
          {samples.slice(0, 8).map((s) => (
            <div
              key={s.id}
              className="flex items-start justify-between gap-2 p-2.5 rounded-xl bg-[#11131A] border border-white/10"
            >
              <div className="text-xs space-y-0.5 min-w-0">
                <p className="text-[#8E8E93] truncate">In: {s.context_prompt}</p>
                <p className="font-medium text-white truncate">You: {s.user_reply}</p>
              </div>
              <button
                onClick={() => handleDeleteSample(s.id)}
                className="p-1 text-[#71717A] hover:text-rose-400 shrink-0"
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
