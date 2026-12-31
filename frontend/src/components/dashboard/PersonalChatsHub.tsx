"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  MessageCircle,
  Send,
  QrCode,
  Phone,
  RefreshCw,
  LogOut,
  Search,
  Users,
  User,
  Lock,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  UserPlus,
} from "lucide-react";
import {
  addManualPersonalChat,
  connectPersonalWhatsApp,
  disconnectPersonalTelegram,
  disconnectPersonalWhatsApp,
  fetchPersonalChats,
  fetchPersonalTelegramStatus,
  fetchPersonalWhatsAppStatus,
  pollPersonalTelegramQr,
  startPersonalTelegramPhone,
  startPersonalTelegramQr,
  submitPersonalTelegram2fa,
  syncPersonalTelegramChats,
  syncPersonalWhatsAppChats,
  togglePersonalChat,
  verifyPersonalTelegramPhone,
  type MonitoredChat,
  type PersonalTelegramStatus,
  type PersonalWhatsAppStatus,
} from "@/lib/api";
import { useDebounce } from "@/lib/useDebounce";
import { QrCodeCard } from "@/components/ui/QrCodeCard";

interface PersonalChatsHubProps {
  token: string;
  onChanged?: () => void;
}

const inputCls =
  "w-full rounded-xl px-3.5 py-2.5 text-xs outline-none border transition-colors bg-[#06070A] border-white/10 text-white placeholder-slate-500 focus:border-indigo-400/60";

export function PersonalChatsHub({ token, onChanged }: PersonalChatsHubProps) {
  const [activeTab, setActiveTab] = useState<"whatsapp" | "telegram">("telegram");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // WhatsApp Bridge State
  const [waStatus, setWaStatus] = useState<PersonalWhatsAppStatus | null>(null);
  const [waBusy, setWaBusy] = useState(false);

  // Telegram MTProto State
  const [tgStatus, setTgStatus] = useState<PersonalTelegramStatus | null>(null);
  const [tgAuthMode, setTgAuthMode] = useState<"qr" | "phone">("qr");
  const [tgApiId, setTgApiId] = useState("");
  const [tgApiHash, setTgApiHash] = useState("");
  const [tgPhone, setTgPhone] = useState("");
  const [tgCode, setTgCode] = useState("");
  const [tgCodeSent, setTgCodeSent] = useState(false);
  const [tg2faPassword, setTg2faPassword] = useState("");
  const [tgBusy, setTgBusy] = useState(false);

  // Monitored Chats Allowlist
  const [allChats, setChats] = useState<MonitoredChat[]>([]);
  const [chatFilter, setChatFilter] = useState<"all" | "private" | "group">("all");
  const [chatSearch, setChatSearch] = useState("");
  const debouncedSearch = useDebounce(chatSearch, 200);
  const [syncing, setSyncing] = useState(false);
  const [manualName, setManualName] = useState("");
  const [manualPhone, setManualPhone] = useState("");
  const [addingManual, setAddingManual] = useState(false);

  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const providerKey = activeTab === "whatsapp" ? "whatsapp_bridge" : "telegram_mtproto";

  const chats = useMemo(() => allChats.filter(c => c.provider === providerKey), [allChats, providerKey]);
  const latest = chats.filter(c => c.enabled && c.last_message_at)
    .map(c => c.last_message_at!).sort().at(-1);

  const loadChats = useCallback(
    async (provider: string) => {
      if (!token) return;
      try {
        const list = await fetchPersonalChats(token, provider);
        setChats(prev => [...prev.filter(c => c.provider !== provider), ...list]);
      } catch {
        setError("Could not load conversations. Retry with Sync.");
      }
    },
    [token]
  );

  const loadStatuses = useCallback(async () => {
    if (!token) return;
    const [wa, tg] = await Promise.all([
      fetchPersonalWhatsAppStatus(token).catch(() => null),
      fetchPersonalTelegramStatus(token).catch(() => null),
    ]);
    if (wa) setWaStatus(wa);
    if (tg) setTgStatus(tg);
    else setError("Telegram status unavailable. Refresh the page to retry.");
  }, [token]);

  useEffect(() => {
    void loadStatuses();
  }, [loadStatuses]);

  useEffect(() => {
    void loadChats(providerKey);
  }, [loadChats, providerKey]);

  // Poll QR / connection transitions while pending
  useEffect(() => {
    if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    const shouldPollWa =
      activeTab === "whatsapp" &&
      waStatus &&
      ["starting", "qr", "reconnecting"].includes(waStatus.status);
    const shouldPollTg =
      activeTab === "telegram" && tgStatus && ["qr_pending", "reconnecting"].includes(tgStatus.status);

    if (!shouldPollWa && !shouldPollTg) return;

    let cancelled = false;
    pollTimerRef.current = setInterval(async () => {
      if (shouldPollWa) {
        const next = await fetchPersonalWhatsAppStatus(token).catch(() => null);
        if (next && !cancelled) {
          setWaStatus(next);
          if (next.status === "connected") {
            setNotice("WhatsApp linked! Toggle which 1-on-1 chats or groups to monitor below.");
            void loadChats("whatsapp_bridge");
            setTimeout(() => void loadChats("whatsapp_bridge"), 1500);
            setTimeout(() => void loadChats("whatsapp_bridge"), 4000);
            setTimeout(() => void loadChats("whatsapp_bridge"), 8000);
            onChanged?.();
          }
        }
      }
      if (shouldPollTg) {
        const next = await pollPersonalTelegramQr(token).catch(() => null);
        if (next && !cancelled) {
          setTgStatus((prev) => ({
            configured: prev?.configured ?? true,
            ...next,
          }));
          if (next.status === "connected") {
            setNotice("Telegram personal account linked! Pick chats to monitor below.");
            void loadChats("telegram_mtproto");
            onChanged?.();
          }
        }
      }
    }, 2500);

    return () => {
      cancelled = true;
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, [activeTab, waStatus, tgStatus, token, loadChats, onChanged]);

  const handleWaConnect = async () => {
    setError(null);
    setNotice(null);
    setWaBusy(true);
    try {
      const res = await connectPersonalWhatsApp(token);
      setWaStatus(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start WhatsApp QR session");
    } finally {
      setWaBusy(false);
    }
  };

  const handleWaDisconnect = async () => {
    setError(null);
    setWaBusy(true);
    try {
      await disconnectPersonalWhatsApp(token);
      setWaStatus((prev) =>
        prev ? { ...prev, status: "disconnected", qr: null, account_label: null } : null
      );
      setNotice("WhatsApp unlinked.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Disconnect failed");
    } finally {
      setWaBusy(false);
    }
  };

  const handleTgQrStart = async () => {
    setError(null);
    setNotice(null);
    setTgBusy(true);
    try {
      const payload: { api_id?: number; api_hash?: string } = {};
      if (tgApiId.trim()) payload.api_id = Number(tgApiId.trim());
      if (tgApiHash.trim()) payload.api_hash = tgApiHash.trim();
      const res = await startPersonalTelegramQr(token, payload);
      setTgStatus({ ...res, configured: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start Telegram QR login");
    } finally {
      setTgBusy(false);
    }
  };

  const handleTg2faSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setTgBusy(true);
    try {
      const res = await submitPersonalTelegram2fa(token, tg2faPassword);
      setTgStatus({ configured: true, status: res.status, account_label: res.account_label });
      setTg2faPassword("");
      setNotice("Telegram personal chats connected!");
      await loadChats("telegram_mtproto");
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid 2FA password");
    } finally {
      setTgBusy(false);
    }
  };

  const handleTgPhoneStart = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setTgBusy(true);
    try {
      const payload: { phone: string; api_id?: number; api_hash?: string } = {
        phone: tgPhone.trim(),
      };
      if (tgApiId.trim()) payload.api_id = Number(tgApiId.trim());
      if (tgApiHash.trim()) payload.api_hash = tgApiHash.trim();
      await startPersonalTelegramPhone(token, payload);
      setTgCodeSent(true);
      setNotice("Verification code sent to your Telegram app.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send OTP");
    } finally {
      setTgBusy(false);
    }
  };

  const handleTgPhoneVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setTgBusy(true);
    try {
      const res = await verifyPersonalTelegramPhone(token, {
        code: tgCode.trim(),
        password: tg2faPassword || undefined,
      });
      if (res.status === "2fa_required") {
        setTgStatus({ configured: true, status: "2fa_required" });
        setNotice("Enter your Telegram 2-step verification password to finish.");
      } else {
        setTgStatus({ configured: true, status: "connected", account_label: res.account_label });
        setTgCode("");
        setTg2faPassword("");
        setTgCodeSent(false);
        setNotice("Telegram personal chats connected!");
        await loadChats("telegram_mtproto");
        onChanged?.();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setTgBusy(false);
    }
  };

  const handleTgDisconnect = async () => {
    setError(null);
    setTgBusy(true);
    try {
      await disconnectPersonalTelegram(token);
      setTgStatus((prev) => ({
        configured: prev?.configured ?? false,
        status: "disconnected",
        account_label: null,
        qr_url: null,
      }));
      setNotice("Telegram personal session disconnected and wiped.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Disconnect failed");
    } finally {
      setTgBusy(false);
    }
  };

  const handleSyncChats = async () => {
    setError(null);
    setSyncing(true);
    try {
      if (activeTab === "whatsapp") {
        const res = await syncPersonalWhatsAppChats(token);
        setChats(prev => [...prev.filter(c => c.provider !== providerKey), ...res.chats]);
        setNotice(`Synced ${res.synced} WhatsApp chats.`);
      } else {
        const res = await syncPersonalTelegramChats(token);
        setChats(prev => [...prev.filter(c => c.provider !== providerKey), ...res.chats]);
        setNotice(`Synced ${res.synced} Telegram dialogs.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to sync chats");
    } finally {
      setSyncing(false);
    }
  };

  const handleToggleChat = async (chat: MonitoredChat) => {
    const nextEnabled = !chat.enabled;

    setChats((prev) =>
      prev.map((c) => (c.id === chat.id ? { ...c, enabled: nextEnabled } : c))
    );
    try {
      const updated = await togglePersonalChat(token, chat.id, nextEnabled);
      setChats((prev) => prev.map((c) => (c.id === chat.id ? updated : c)));
    } catch (err) {
      setChats(prev => prev.map(c => c.id === chat.id ? chat : c));
      setError(err instanceof Error ? err.message : "Failed to update chat toggle");
    }
  };

  const filteredChats = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return chats.filter((c) => {
      if (chatFilter === "private" && c.chat_type !== "private") return false;
      if (chatFilter === "group" && c.chat_type === "private") return false;
      if (!q) return true;
      return (c.chat_title ?? c.chat_id).toLowerCase().includes(q);
    });
  }, [chats, chatFilter, debouncedSearch]);

  const enabledCount = chats.filter((c) => c.enabled).length;
  const isConnected =
    activeTab === "whatsapp"
      ? waStatus?.status === "connected"
      : tgStatus?.status === "connected";

  useEffect(() => {
    if (!isConnected) return;
    const timer = setInterval(() => {
      if (document.hidden || waBusy || tgBusy || syncing) return;
      void loadStatuses();
      void loadChats(providerKey);
    }, 20000);
    return () => clearInterval(timer);
  }, [isConnected, loadStatuses, loadChats, providerKey, waBusy, tgBusy, syncing]);

  // Auto-poll chats briefly right after linking if none have populated yet
  useEffect(() => {
    if (!isConnected || chats.length > 0 || !token) return;
    let attempts = 0;
    const timer = setInterval(() => {
      attempts += 1;
      void loadChats(providerKey);
      if (attempts >= 5) clearInterval(timer);
    }, 3000);
    return () => clearInterval(timer);
  }, [isConnected, chats.length, token, providerKey, loadChats]);

  const handleAddManualContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualPhone.trim()) return;
    setError(null);
    setAddingManual(true);
    try {
      const created = await addManualPersonalChat(token, {
        provider: "whatsapp_bridge",
        phone: manualPhone.trim(),
        chat_title: manualName.trim() || undefined,
      });
      setChats((prev) => {
        const filtered = prev.filter((c) => c.id !== created.id);
        return [created, ...filtered];
      });
      setManualName("");
      setManualPhone("");
      setNotice(`Added & enabled ${created.chat_title ?? created.chat_id}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add contact");
    } finally {
      setAddingManual(false);
    }
  };

  return (
    <div className="rounded-2xl aurora-panel overflow-hidden">
      {/* Header & Tabs */}
      <div className="px-5 py-4 border-b border-white/10 bg-[#06070A]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-white">
              Personal accounts
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-300">
              <Lock size={10} /> Opt-in
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Link your account directly — every chat starts OFF until you toggle it on.
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-[#0B0D13] border border-white/10 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              void loadStatuses();
              setNotice(null);
              setChatSearch("");
              setChatFilter("all");
              setActiveTab("telegram");
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === "telegram"
                ? "bg-sky-500 text-[#06070A]"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <Send size={13} />
            Telegram
          </button>
          <button
            type="button"
            onClick={() => {
              void loadStatuses();
              setNotice(null);
              setChatSearch("");
              setChatFilter("all");
              setActiveTab("whatsapp");
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === "whatsapp"
                ? "bg-emerald-500 text-[#06070A]"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <MessageCircle size={13} />
            WhatsApp
          </button>
        </div>
      </div>

      <div className="p-5 space-y-5">
        {error && (
          <div className="flex items-center gap-2 text-xs text-rose-300 border border-rose-500/25 bg-rose-500/10 rounded-xl px-3.5 py-2.5">
            <AlertCircle size={14} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {notice && (
          <div className="flex items-center gap-2 text-xs text-emerald-300 border border-emerald-500/25 bg-emerald-500/10 rounded-xl px-3.5 py-2.5">
            <CheckCircle2 size={14} className="shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        <div role="status" className="space-y-1 text-xs leading-5 text-slate-300">
          {isConnected ? (
            <>
              <p className="font-semibold text-emerald-300">Account linked &middot; {enabledCount} chats enabled</p>
              {enabledCount === 0 ? "Choose a chat below to start receiving messages." :
                latest ? "Last message received " + new Date(/Z|[+-]\d\d:\d\d$/.test(latest) ? latest : latest + "Z").toLocaleString()
                : "Waiting for a message in an enabled chat. Check here after the next message."}
            </>
          ) : activeTab === "telegram" ? (
            tgStatus?.error || (tgStatus?.status === "reconnecting" ? "Reconnecting to Telegram..." :
              "Linking gives TwinLabs a Telegram account session. Chat names sync first. Only enabled chats are processed. For group-only access, use the bot below.")
          ) : "Link WhatsApp as a device, then choose which conversations to process."}
        </div>

        {/* WHATSAPP TAB */}
        {activeTab === "whatsapp" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2.5">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    waStatus?.status === "connected"
                      ? "bg-emerald-400"
                      : waStatus?.status === "qr"
                      ? "bg-amber-400 animate-pulse"
                      : "bg-slate-500"
                  }`}
                />
                <span className="text-xs font-mono text-slate-300">
                  {waStatus?.status === "connected"
                    ? `Connected: ${waStatus.account_label ?? "WhatsApp"}`
                    : waStatus?.status === "bridge_offline"
                    ? "Local WhatsApp bridge offline (port 8010)"
                    : waStatus?.status === "qr"
                    ? "Waiting for phone scan..."
                    : tgStatus?.status === "reconnecting" ? "Reconnecting..." : "Not linked"}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {waStatus?.status !== "connected" ? (
                  <button
                    type="button"
                    onClick={handleWaConnect}
                    disabled={waBusy || waStatus?.bridge_online === false}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 text-[#06070A] text-xs font-semibold hover:bg-emerald-400 transition-colors disabled:opacity-50"
                  >
                    <QrCode size={13} />
                    {waBusy ? "Starting..." : "Connect WhatsApp (QR)"}
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleSyncChats}
                      disabled={syncing}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg aurora-card text-xs font-semibold text-slate-200 hover:text-white disabled:opacity-50"
                    >
                      <RefreshCw size={12} className={syncing ? "animate-spin" : ""} />
                      Sync Chats
                    </button>
                    <button
                      type="button"
                      onClick={handleWaDisconnect}
                      disabled={waBusy}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-300 text-xs font-semibold hover:bg-rose-500/20"
                    >
                      <LogOut size={12} />
                      Unlink
                    </button>
                  </>
                )}
              </div>
            </div>

            {waStatus?.status === "bridge_offline" && (
              <p className="text-xs text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3.5 py-2.5">
                {waStatus.error || "Run node index.mjs inside D:\\ai_twin\\whatsapp_bridge to enable QR linking."}
              </p>
            )}

            {waStatus?.status === "qr" && waStatus.qr && (
              <QrCodeCard
                value={waStatus.qr}
                title="Scan with WhatsApp on your phone"
                subtitle="Open WhatsApp → Linked Devices → Link a Device, then scan this QR code. Your 1-on-1 DMs and groups will appear below (all paused until you enable them)."
              />
            )}
          </div>
        )}

        {/* TELEGRAM PERSONAL TAB */}
        {activeTab === "telegram" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2.5">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    tgStatus?.status === "connected"
                      ? "bg-sky-400"
                      : tgStatus?.status === "qr_pending" || tgStatus?.status === "2fa_required"
                      ? "bg-amber-400 animate-pulse"
                      : "bg-slate-500"
                  }`}
                />
                <span className="text-xs font-mono text-slate-300">
                  {tgStatus?.status === "connected"
                    ? `Connected: ${tgStatus.account_label ?? "Telegram"}`
                    : tgStatus?.status === "2fa_required"
                    ? "2-step verification password required"
                    : tgStatus?.status === "qr_pending"
                    ? "Waiting for Telegram QR scan..."
                    : tgStatus?.status === "reconnecting" ? "Reconnecting..." : "Not linked"}
                </span>
              </div>

              {tgStatus?.status === "connected" && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSyncChats}
                    disabled={syncing}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg aurora-card text-xs font-semibold text-slate-200 hover:text-white disabled:opacity-50"
                  >
                    <RefreshCw size={12} className={syncing ? "animate-spin" : ""} />
                    Sync Chats
                  </button>
                  <button
                    type="button"
                    onClick={handleTgDisconnect}
                    disabled={tgBusy || !tgStatus}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-300 text-xs font-semibold hover:bg-rose-500/20"
                  >
                    <LogOut size={12} />
                    Disconnect
                  </button>
                </div>
              )}
            </div>

            {tgStatus?.status !== "connected" && (
              <div className="space-y-4">
                {tgStatus?.configured === false && (
                  <div className="rounded-xl bg-[#0B0D13] border border-sky-400/25 p-4 space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <p className="text-xs font-semibold text-white">
                        Telegram app credentials required on this server
                      </p>
                      <a
                        href="https://my.telegram.org"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300"
                      >
                        Get from my.telegram.org <ExternalLink size={11} />
                      </a>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        className={inputCls}
                        placeholder="API ID (e.g. 12345678)"
                        value={tgApiId}
                        onChange={(e) => setTgApiId(e.target.value)}
                      />
                      <input
                        className={inputCls}
                        type="password"
                        placeholder="API Hash"
                        value={tgApiHash}
                        onChange={(e) => setTgApiHash(e.target.value)}
                      />
                    </div>
                  </div>
                )}

                {tgStatus?.status === "2fa_required" ? (
                  <form onSubmit={handleTg2faSubmit} className="flex gap-2 max-w-md">
                    <input
                      className={inputCls}
                      type="password"
                      required
                      placeholder="Telegram 2-Step Verification Password"
                      value={tg2faPassword}
                      onChange={(e) => setTg2faPassword(e.target.value)}
                    />
                    <button
                      type="submit"
                      disabled={tgBusy || !tgStatus}
                      className="px-4 py-2 rounded-xl bg-sky-500 text-[#06070A] text-xs font-semibold shrink-0 hover:bg-sky-400 disabled:opacity-50"
                    >
                      Verify
                    </button>
                  </form>
                ) : (
                  <div className="space-y-3">
                    <div className="inline-flex gap-2">
                      <button
                        type="button"
                        onClick={() => setTgAuthMode("qr")}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                          tgAuthMode === "qr"
                            ? "border-sky-400/50 bg-sky-500/15 text-sky-300"
                            : "border-white/10 text-slate-400 hover:text-white"
                        }`}
                      >
                        <QrCode size={12} /> QR Login
                      </button>
                      <button
                        type="button"
                        onClick={() => setTgAuthMode("phone")}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                          tgAuthMode === "phone"
                            ? "border-sky-400/50 bg-sky-500/15 text-sky-300"
                            : "border-white/10 text-slate-400 hover:text-white"
                        }`}
                      >
                        <Phone size={12} /> Phone + OTP
                      </button>
                    </div>

                    {tgAuthMode === "qr" ? (
                      <div className="space-y-3">
                        <button
                          type="button"
                          onClick={handleTgQrStart}
                          disabled={tgBusy || !tgStatus}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-500 text-[#06070A] text-xs font-semibold hover:bg-sky-400 disabled:opacity-50"
                        >
                          <QrCode size={13} />
                          {tgBusy ? "Generating QR..." : "Generate Telegram QR"}
                        </button>
                        {tgStatus?.status === "qr_pending" && tgStatus.qr_url && (
                          <QrCodeCard
                            key={tgStatus.qr_url}
                            value={tgStatus.qr_url}
                            title="Scan with Telegram"
                            subtitle="Open Telegram → Settings → Devices → Link Desktop Device, then scan this QR code. The code refreshes automatically while you wait."
                          />
                        )}
                      </div>
                    ) : !tgCodeSent ? (
                      <form onSubmit={handleTgPhoneStart} className="flex gap-2 max-w-md">
                        <input
                          className={inputCls}
                          required
                          placeholder="+91 98765 43210"
                          value={tgPhone}
                          onChange={(e) => setTgPhone(e.target.value)}
                        />
                        <button
                          type="submit"
                          disabled={tgBusy || !tgStatus}
                          className="px-4 py-2 rounded-xl bg-sky-500 text-[#06070A] text-xs font-semibold shrink-0 hover:bg-sky-400 disabled:opacity-50"
                        >
                          Send Code
                        </button>
                      </form>
                    ) : (
                      <form onSubmit={handleTgPhoneVerify} className="flex gap-2 max-w-md">
                        <input
                          className={inputCls}
                          required
                          placeholder="Login code from Telegram"
                          value={tgCode}
                          onChange={(e) => setTgCode(e.target.value)}
                        />
                        <button
                          type="submit"
                          disabled={tgBusy || !tgStatus}
                          className="px-4 py-2 rounded-xl bg-sky-500 text-[#06070A] text-xs font-semibold shrink-0 hover:bg-sky-400 disabled:opacity-50"
                        >
                          Connect
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* UNIFIED SEARCHABLE ALLOWLIST */}
        {(isConnected || chats.length > 0) && (
          <div className="pt-4 border-t border-white/10 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold text-white">
                  Choose chats to monitor
                </span>
                <span className="text-[11px] font-mono text-emerald-400">
                  {enabledCount} active / {chats.length} total
                </span>
                <div className="inline-flex rounded-lg bg-[#0B0D13] border border-white/10 p-0.5 ml-1">
                  {(["all", "private", "group"] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setChatFilter(f)}
                      className={`px-2.5 py-1 rounded-md text-[10px] font-mono uppercase transition-colors ${
                        chatFilter === f
                          ? "bg-white text-[#06070A] font-semibold"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      {f === "private" ? "DMs" : f}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative w-full sm:w-60">
                <Search
                  size={13}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                />
                <input
                  className="w-full rounded-lg pl-8 pr-3 py-1.5 text-xs bg-[#06070A] border border-white/10 text-white placeholder-slate-500 outline-none focus:border-indigo-400/60"
                  placeholder="Search contact or group..."
                  value={chatSearch}
                  onChange={(e) => setChatSearch(e.target.value)}
                />
              </div>
            </div>

            {activeTab === "whatsapp" && isConnected && (
              <form
                onSubmit={handleAddManualContact}
                className="flex flex-col sm:flex-row gap-2 p-3 rounded-xl bg-[#0B0D13] border border-white/10"
              >
                <input
                  className={inputCls}
                  placeholder="Contact name (e.g. Mom)"
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                />
                <input
                  className={inputCls}
                  required
                  placeholder="Phone with country code (+91...)"
                  value={manualPhone}
                  onChange={(e) => setManualPhone(e.target.value)}
                />
                <button
                  type="submit"
                  disabled={addingManual}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 text-[#06070A] text-xs font-semibold shrink-0 hover:bg-emerald-400 disabled:opacity-50"
                >
                  <UserPlus size={13} />
                  {addingManual ? "Adding..." : "Add 1-on-1 DM"}
                </button>
              </form>
            )}

            {filteredChats.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                No chats discovered yet. Click <strong>Sync Chats</strong> or wait for a message.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[300px] overflow-y-auto pr-1">
                {filteredChats.map((chat) => (
                  <button
                    key={chat.id}
                    type="button"
                    onClick={() => void handleToggleChat(chat)}
                    className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl border text-left transition-all ${
                      chat.enabled
                        ? "border-emerald-400/40 bg-emerald-500/10 text-white"
                        : "border-white/10 bg-[#0B0D13] text-slate-300 hover:border-white/20"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                          chat.chat_type === "private"
                            ? "bg-indigo-500/15 text-indigo-300"
                            : "bg-sky-500/15 text-sky-300"
                        }`}
                      >
                        {chat.chat_type === "private" ? (
                          <User size={13} />
                        ) : (
                          <Users size={13} />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-medium truncate">
                          {chat.chat_title || chat.chat_id}
                        </p>
                        <p className="text-[10px] font-mono uppercase text-slate-500">
                          {chat.chat_type === "private" ? "Personal DM" : chat.chat_type}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                        chat.enabled
                          ? "bg-emerald-400 text-[#06070A]"
                          : "bg-white/[0.06] text-slate-400"
                      }`}
                    >
                      {chat.enabled ? "ON" : "OFF"}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
