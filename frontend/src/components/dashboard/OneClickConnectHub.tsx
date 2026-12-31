"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Lock,
  MessageCircle,
  RefreshCw,
  Send,
  Sparkles,
} from "lucide-react";
import {
  fetchMeProfile,
  fetchTelegramChats,
  fetchVaultStatus,
  registerVaultPublicKey,
  updateMeProfile,
  type TelegramChatRecord,
  type UserProfile,
  type VaultStatus,
} from "@/lib/api";
import { getToken } from "@/lib/auth";
import {
  generateVaultKeypair,
  getLocalPublicKeyPem,
  syncVaultFromServer,
} from "@/lib/vault";
import { TelegramConnectButton } from "./TelegramConnectButton";

export function OneClickConnectHub({ onSynced }: { onSynced?: () => void }) {
  const [token, setToken] = useState("");
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [vault, setVault] = useState<VaultStatus | null>(null);
  const [tgChats, setTgChats] = useState<TelegramChatRecord[]>([]);
  const [waInput, setWaInput] = useState("");
  const [waBusy, setWaBusy] = useState(false);
  const [vaultBusy, setVaultBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = async (authToken: string) => {
    try {
      const [p, v, chats] = await Promise.all([
        fetchMeProfile(authToken),
        fetchVaultStatus(authToken),
        fetchTelegramChats(authToken).catch(() => []),
      ]);
      setProfile(p);
      setVault(v);
      setTgChats(chats);
      if (p.whatsapp_phone) setWaInput(p.whatsapp_phone);
    } catch {
      // silent
    }
  };

  useEffect(() => {
    const t = getToken() ?? "";
    setToken(t);
    if (t) load(t);
  }, []);

  const handleConnectWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !waInput.trim()) return;
    setWaBusy(true);
    try {
      const updated = await updateMeProfile(token, { whatsapp_phone: waInput.trim() });
      setProfile(updated);
      setFeedback("WhatsApp number linked! Forward any chat or voice note to your TwinLabs WhatsApp bot.");
      setTimeout(() => setFeedback(null), 5000);
    } finally {
      setWaBusy(false);
    }
  };

  const handleOneClickVault = async () => {
    if (!token) return;
    setVaultBusy(true);
    try {
      if (vault?.vault_enabled) {
        const res = await syncVaultFromServer(token);
        await load(token);
        onSynced?.();
        setFeedback(`Synced ${res.syncedTasks} task(s) & ${res.syncedMemories} memory item(s) to this device.`);
      } else {
        let pem = await getLocalPublicKeyPem();
        if (!pem) {
          const gen = await generateVaultKeypair();
          pem = gen.publicKeyPem;
        }
        await registerVaultPublicKey(token, pem, false);
        await load(token);
        setFeedback("Local-First RSA-2048 Vault activated! New extractions are end-to-end sealed for this device.");
      }
      setTimeout(() => setFeedback(null), 5000);
    } finally {
      setVaultBusy(false);
    }
  };

  const activeTgGroups = tgChats.filter((c) => !c.muted);

  return (
    <div className="rounded-2xl border border-white/10 bg-[#0D0F14] p-5 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Sparkles size={14} className="text-emerald-400" />
          <h2 className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#8E8E93]">
            1-Click Quick Connect
          </h2>
        </div>
        {feedback && (
          <span className="text-xs font-mono text-emerald-400">
            {feedback}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* 1. Telegram */}
        <div className="p-4 rounded-xl bg-[#11131A] border border-white/10 hover:border-white/20 transition-colors flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/10 text-sky-400 flex items-center justify-center shrink-0">
                <Send size={15} />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">Telegram Groups</p>
                <p className="text-[11px] text-[#8E8E93] truncate">
                  {profile?.telegram_connected && activeTgGroups.length > 0
                    ? `Listening: ${activeTgGroups
                        .map((g) => g.chat_title || g.chat_id)
                        .join(", ")}`
                    : profile?.telegram_connected
                    ? "Click Select Groups to add a group"
                    : "Texts, groups & voice notes"}
                </p>
              </div>
            </div>
            {profile?.telegram_connected && activeTgGroups.length > 0 ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 shrink-0 whitespace-nowrap">
                <CheckCircle2 size={11} />
                Connected · {activeTgGroups.length} group
                {activeTgGroups.length === 1 ? "" : "s"}
              </span>
            ) : profile?.telegram_connected ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/25 text-amber-300 shrink-0 whitespace-nowrap">
                Bot Linked · 0 Groups
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/10 text-[#71717A] shrink-0 whitespace-nowrap">
                Not connected
              </span>
            )}
          </div>
          <TelegramConnectButton
            token={token}
            onConnected={() => token && load(token)}
            onGroupPickerOpened={() => token && load(token)}
          />
        </div>

        {/* 2. WhatsApp */}
        <div className="p-4 rounded-xl bg-[#11131A] border border-white/10 hover:border-white/20 transition-colors flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 flex items-center justify-center">
                <MessageCircle size={15} />
              </div>
              <div>
                <p className="text-sm font-semibold text-white">WhatsApp</p>
                <p className="text-[11px] text-[#8E8E93]">Cloud API + Voice Notes</p>
              </div>
            </div>
            {profile?.whatsapp_phone && (
              <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-400">
                <CheckCircle2 size={12} /> Linked
              </span>
            )}
          </div>
          <form onSubmit={handleConnectWhatsApp} className="flex gap-1.5">
            <input
              value={waInput}
              onChange={(e) => setWaInput(e.target.value)}
              placeholder="+91 9876543210"
              className="flex-1 min-w-0 rounded-lg px-3 py-1.5 text-xs font-mono bg-[#070708] border border-white/10 text-white placeholder-[#71717A] outline-none focus:border-emerald-400/60"
            />
            <button
              type="submit"
              disabled={waBusy || !waInput.trim()}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-[#070708] hover:bg-zinc-200 disabled:opacity-50 shrink-0 transition-colors"
            >
              {waBusy ? "..." : profile?.whatsapp_phone ? "Update" : "Connect"}
            </button>
          </form>
        </div>

        {/* 3. Local-First Vault */}
        <div className="p-4 rounded-xl bg-[#11131A] border border-white/10 hover:border-white/20 transition-colors flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 flex items-center justify-center">
                <Lock size={15} />
              </div>
              <div>
                <p className="text-sm font-semibold text-white">Local-First Vault</p>
                <p className="text-[11px] text-[#8E8E93]">
                  {vault?.vault_enabled
                    ? `${vault.pending_count} pending encrypted item(s)`
                    : "Store tasks & memories on this device"}
                </p>
              </div>
            </div>
          </div>
          <button
            type="button"
            disabled={vaultBusy}
            onClick={handleOneClickVault}
            className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 ${
              vault?.vault_enabled
                ? "bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/25"
                : "bg-white text-[#070708] hover:bg-zinc-200"
            }`}
          >
            {vault?.vault_enabled ? (
              <>
                <RefreshCw size={12} className={vaultBusy ? "animate-spin" : ""} />
                Sync Encrypted Vault
              </>
            ) : (
              <>
                <Lock size={12} />
                Enable Local Vault (1 Click)
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
