"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ExternalLink,
  Plus,
  RefreshCw,
  Users,
} from "lucide-react";
import {
  fetchTelegramChats,
  fetchTelegramConnectLink,
  updateTelegramChat,
  type TelegramChatRecord,
} from "@/lib/api";

interface TelegramGroupPickerProps {
  token: string;
  telegramConnected?: boolean;
  pollTrigger?: number;
}

export function TelegramGroupPicker({
  token,
  telegramConnected = false,
  pollTrigger = 0,
}: TelegramGroupPickerProps) {
  const [chats, setChats] = useState<TelegramChatRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [openingPicker, setOpeningPicker] = useState(false);
  const [waitingForGroup, setWaitingForGroup] = useState(false);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const activeIds = useRef(new Set<string>());

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const loadChats = useCallback(async () => {
    if (!token) return [];
    const list = await fetchTelegramChats(token);
    setChats(list);
    activeIds.current = new Set(list.filter(c => !c.muted).map(c => c.chat_id));
    return list;
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    fetchTelegramChats(token)
      .then((list) => {
        if (!active) return;
        setChats(list);
        activeIds.current = new Set(list.filter(c => !c.muted).map(c => c.chat_id));
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Could not load linked groups"
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      stopPolling();
    };
  }, [token, stopPolling]);

  const startLivePoll = useCallback(() => {
    if (!token) return;
    stopPolling();
    setWaitingForGroup(true);
    const baseline = activeIds.current;
    const startedAt = Date.now();

    pollRef.current = setInterval(async () => {
      if (Date.now() - startedAt > 120_000) {
        stopPolling();
        setWaitingForGroup(false);
        setError("No new group detected. Check the bot was added, then send /link in that group and refresh.");
        return;
      }
      try {
        const list = await fetchTelegramChats(token);
        setChats(list);
        if (list.some(c => !c.muted && !baseline.has(c.chat_id))) {
          activeIds.current = new Set(list.filter(c => !c.muted).map(c => c.chat_id));
          setWaitingForGroup(false);
          stopPolling();
        }
      } catch {
        // ignore transient polling errors
      }
    }, 3000);
  }, [token, stopPolling]);

  useEffect(() => {
    if (pollTrigger > 0) {
      const raf = requestAnimationFrame(() => {
        startLivePoll();
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [pollTrigger, startLivePoll]);

  const handleAddGroups = async () => {
    if (!token) {
      setError("Please sign in first.");
      return;
    }
    setOpeningPicker(true);
    setError(null);
    try {
      const data = await fetchTelegramConnectLink(token);
      window.open(data.group_picker_link, "_blank", "noopener,noreferrer");
      startLivePoll();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not open Telegram group picker"
      );
    } finally {
      setOpeningPicker(false);
    }
  };

  const handleToggle = async (chat: TelegramChatRecord) => {
    if (!token) return;
    const nextMuted = !chat.muted;
    setTogglingId(chat.id);
    setError(null);
    setChats((prev) =>
      prev.map((item) =>
        item.id === chat.id ? { ...item, muted: nextMuted } : item
      )
    );
    try {
      const updated = await updateTelegramChat(token, chat.id, nextMuted);
      const ids = new Set(activeIds.current);
      if (updated.muted) ids.delete(updated.chat_id);
      else ids.add(updated.chat_id);
      activeIds.current = ids;
      setChats((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
    } catch (err) {
      setChats((prev) =>
        prev.map((item) =>
          item.id === chat.id ? { ...item, muted: chat.muted } : item
        )
      );
      setError(
        err instanceof Error ? err.message : "Failed to update group setting"
      );
    } finally {
      setTogglingId(null);
    }
  };

  const activeCount = chats.filter((c) => !c.muted).length;

  return (
    <section className="rounded-2xl aurora-panel overflow-hidden">
      <div className="px-5 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-3 bg-[#06070A]/40">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-400 shrink-0">
            <Users size={15} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-white">
                Your groups
              </h2>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-white/[0.06] text-slate-300">
                {activeCount}/{chats.length} active
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Turn off a group to pause new messages.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {waitingForGroup && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-400">
              <RefreshCw size={11} className="animate-spin" />
              Waiting for Telegram...
            </span>
          )}
          <button
            type="button"
            onClick={() => void loadChats()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white border border-white/10 hover:border-white/20 transition-colors"
            title="Refresh linked chats"
          >
            <RefreshCw size={12} />
            Sync
          </button>
          <button
            type="button"
            onClick={handleAddGroups}
            disabled={openingPicker}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white text-[#070708] text-xs font-semibold hover:bg-zinc-200 transition-colors disabled:opacity-60"
          >
            <Plus size={13} />
            {openingPicker ? "Opening..." : "Select groups"}
            <ExternalLink size={11} className="opacity-70" />
          </button>
        </div>
      </div>

      {error && (
        <div className="mx-5 mt-4 flex items-center gap-2 text-xs text-rose-300 border border-rose-500/25 bg-rose-500/10 rounded-xl px-3.5 py-2.5">
          <AlertCircle size={13} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {waitingForGroup && <p role="status" className="px-5 pt-4 text-sm text-sky-200">
        Confirm the group in Telegram. If it stays missing, send /link in that group and click Sync.
      </p>}
      <div className="p-5">
        {loading ? (
          <div className="space-y-2.5 animate-pulse">
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className="h-14 rounded-xl bg-white/[0.03] border border-white/[0.08]"
              />
            ))}
          </div>
        ) : chats.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.015] px-5 py-7 text-center space-y-2">
            <p className="text-sm font-medium text-white">
              {telegramConnected
                ? "No groups linked yet"
                : "Connect Telegram, then pick your groups"}
            </p>
            <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
              Choose <strong>Select groups</strong>, pick a group in Telegram and tap <strong>Add Bot</strong>.
              Only add the bot where members agree to AI processing.
              If Telegram posts /start automatically, return here and wait for the group to appear.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.08] border border-white/[0.08] rounded-xl overflow-hidden bg-[#06070A]/40">
            {chats.map((chat) => {
              const isExtracting = !chat.muted;
              const isBusy = togglingId === chat.id;
              return (
                <div
                  key={chat.id}
                  className="px-4 py-3.5 flex items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${
                          isExtracting ? "bg-emerald-400" : "bg-zinc-600"
                        }`}
                      />
                      <p className="text-sm font-medium text-white truncate">
                        {chat.chat_title || `Group ${chat.chat_id}`}
                      </p>
                    </div>
                    <p className="pl-4 text-[11px] font-mono text-slate-400 uppercase tracking-wider">
                      {chat.chat_type}
                      <span className="mx-2 text-white/20">·</span>
                      <span
                        className={
                          isExtracting ? "text-emerald-400" : "text-slate-500"
                        }
                      >
                        {isExtracting ? "On" : "Paused"}
                      </span>
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={isExtracting}
                    aria-label={`Read messages from ${
                      chat.chat_title || `Group ${chat.chat_id}`
                    }`}
                    disabled={isBusy}
                    onClick={() => void handleToggle(chat)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors disabled:opacity-50 ${
                      isExtracting
                        ? "bg-emerald-500/80 border-emerald-400/50"
                        : "bg-white/10 border-white/15"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        isExtracting ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
      {activeCount > 0 && <details className="px-5 pb-5 text-sm text-slate-300">
        <summary className="cursor-pointer text-indigo-300">How do I test a group?</summary>
        <p className="mt-2 leading-6">Send a message like &ldquo;I will finish the report tomorrow by 5 PM&rdquo; in the group.
          Then open Tasks. The bot can save a task without replying. If nothing appears, check the group is on and the bot can read ordinary messages.</p>
      </details>}
    </section>
  );
}
