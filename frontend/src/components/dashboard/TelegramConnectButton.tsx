"use client";

import { useEffect, useRef, useState } from "react";
import {
  Send,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Plus,
} from "lucide-react";
import { fetchMeProfile, fetchTelegramConnectLink } from "@/lib/api";

interface TelegramConnectButtonProps {
  token: string;
  onConnected?: () => void;
  onGroupPickerOpened?: () => void;
}

export function TelegramConnectButton({
  token,
  onConnected,
  onGroupPickerOpened,
}: TelegramConnectButtonProps) {
  const [link, setLink] = useState<string | null>(null);
  const [groupPickerLink, setGroupPickerLink] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [openingGroups, setOpeningGroups] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    fetchMeProfile(token)
      .then((profile) => {
        if (active && profile.telegram_connected) {
          setConnected(true);
        }
      })
      .catch(() => null);

    return () => {
      active = false;
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [token]);

  const handleConnect = async () => {
    if (!token) {
      setError("Please sign in first.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fetchTelegramConnectLink(token);
      setLink(data.link);
      setGroupPickerLink(data.group_picker_link);
      window.open(data.link, "_blank", "noopener,noreferrer");

      if (pollRef.current) clearInterval(pollRef.current);
      const startedAt = Date.now();
      pollRef.current = setInterval(async () => {
        if (Date.now() - startedAt > 300_000) {
          if (pollRef.current) clearInterval(pollRef.current);
          return;
        }
        try {
          const profile = await fetchMeProfile(token);
          if (profile.telegram_connected) {
            setConnected(true);
            onConnected?.();
            if (pollRef.current) clearInterval(pollRef.current);
          }
        } catch {
          // ignore transient polling errors
        }
      }, 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to connect Telegram");
    } finally {
      setLoading(false);
    }
  };

  const handleOpenGroupPicker = async () => {
    if (!token) {
      setError("Please sign in first.");
      return;
    }
    setOpeningGroups(true);
    setError(null);
    try {
      let target = groupPickerLink;
      if (!target) {
        const data = await fetchTelegramConnectLink(token);
        target = data.group_picker_link;
        setGroupPickerLink(target);
      }
      window.open(target, "_blank", "noopener,noreferrer");
      onGroupPickerOpened?.();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not open Telegram group picker"
      );
    } finally {
      setOpeningGroups(false);
    }
  };

  if (connected) {
    return (
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-400">
            <CheckCircle2 size={14} />
            <span className="text-xs font-mono font-semibold">
              Bot linked
            </span>
          </div>
          <button
            type="button"
            onClick={handleOpenGroupPicker}
            disabled={openingGroups}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white text-[#070708] text-xs font-semibold hover:bg-zinc-200 transition-colors disabled:opacity-60"
          >
            <Plus size={13} />
            {openingGroups ? "Opening..." : "Select Groups"}
            <ExternalLink size={11} className="opacity-70" />
          </button>
        </div>
        {error && (
          <p className="flex items-center gap-1 text-[11px] text-rose-600 dark:text-rose-400 font-semibold">
            <AlertCircle size={12} /> {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        onClick={handleConnect}
        disabled={loading}
        className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-white text-[#070708] text-xs font-semibold hover:bg-zinc-200 transition-colors disabled:opacity-60"
      >
        <Send size={13} />
        {loading ? "Opening Telegram..." : "Link Telegram bot"}
        <ExternalLink size={11} className="opacity-70" />
      </button>

      {link && !error && (
        <p className="text-[11px] text-stone-400 dark:text-zinc-500 font-medium">
          <a href={link} target="_blank" rel="noopener noreferrer" className="underline text-indigo-300">Open Telegram again</a>
        </p>
      )}
      {error && (
        <p className="flex items-center gap-1 text-[11px] text-rose-600 dark:text-rose-400 font-semibold">
          <AlertCircle size={12} /> {error}
        </p>
      )}
    </div>
  );
}
