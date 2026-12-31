"use client";

import { useEffect, useRef, useState } from "react";
import { FadeUp } from "@/components/animation/MotionWrappers";
import { TelegramConnectButton } from "@/components/dashboard/TelegramConnectButton";
import { DraftAndStyleStudio } from "@/components/dashboard/DraftAndStyleStudio";
import {
  Shield,
  Lock,
  RefreshCw,
  Download,
  Upload,
  User as UserIcon,
  MessageSquare,
  Cpu,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Bell,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  disableVault,
  downloadLoraDataset,
  fetchAutoReplyConfig,
  fetchLoraStatus,
  fetchMeMemories,
  fetchMeProfile,
  fetchMeTasks,
  fetchTelegramChats,
  fetchVaultStatus,
  registerVaultPublicKey,
  scheduleLoraTraining,
  updateAutoReplyConfig,
  updateMeProfile,
  updateTelegramChat,
  wipeServerData,
  type ChannelConfig,
  type LoraStatus,
  type TelegramChatRecord,
  type UserProfile,
  type VaultStatus,
} from "@/lib/api";
import { getToken } from "@/lib/auth";
import {
  exportVaultRecoveryBundle,
  generateVaultKeypair,
  getLocalPublicKeyPem,
  hasLocalVaultKey,
  importVaultRecoveryBundle,
  saveLocalMemory,
  saveLocalTask,
  syncVaultFromServer,
} from "@/lib/vault";

export default function SettingsPage() {
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [personaBio, setPersonaBio] = useState("");
  const [whatsappPhone, setWhatsappPhone] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const [vaultStatus, setVaultStatus] = useState<VaultStatus | null>(null);
  const [hasLocalKey, setHasLocalKey] = useState(false);
  const [vaultBusy, setVaultBusy] = useState(false);

  const [telegramConfig, setTelegramConfig] = useState<ChannelConfig>({
    channel: "telegram",
    auto_reply_enabled: true,
    draft_mode_enabled: true,
    confidence_threshold: 0.6,
  });
  const [telegramChats, setTelegramChats] = useState<TelegramChatRecord[]>([]);

  const [lora, setLora] = useState<LoraStatus | null>(null);
  const [wiping, setWiping] = useState(false);

  const importInputRef = useRef<HTMLInputElement | null>(null);

  const flash = (type: "ok" | "err", text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 5000);
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const token = getToken();
      if (!token) throw new Error("Not authenticated");

      const [prof, vStatus, autoRep, chats, loraStat, localKey] = await Promise.all([
        fetchMeProfile(token),
        fetchVaultStatus(token),
        fetchAutoReplyConfig(token),
        fetchTelegramChats(token),
        fetchLoraStatus(token),
        hasLocalVaultKey(),
      ]);

      setProfile(prof);
      setDisplayName(prof.display_name ?? "");
      setPersonaBio(prof.persona_bio ?? "");
      setWhatsappPhone(prof.whatsapp_phone ?? "");
      setVaultStatus(vStatus);
      setHasLocalKey(localKey);
      setTelegramChats(chats);
      setLora(loraStat);

      const tg = autoRep.channels.find((c) => c.channel === "telegram");
      if (tg) setTelegramConfig(tg);
    } catch (err) {
      flash("err", err instanceof Error ? err.message : "Failed to load settings");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const token = getToken();
      if (!token) throw new Error("Not authenticated");
      const updated = await updateMeProfile(token, {
        display_name: displayName || null,
        persona_bio: personaBio || null,
        whatsapp_phone: whatsappPhone || null,
      });
      setProfile(updated);
      flash("ok", "AI Twin persona saved.");
    } catch (err) {
      flash("err", err instanceof Error ? err.message : "Failed to save profile");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleToggleProfileFlag = async (
    field: "bot_paused" | "daily_digest_enabled",
    value: boolean
  ) => {
    try {
      const token = getToken();
      if (!token) throw new Error("Not authenticated");
      const updated = await updateMeProfile(token, { [field]: value });
      setProfile(updated);
      flash("ok", "Preference updated.");
    } catch (err) {
      flash("err", err instanceof Error ? err.message : "Update failed");
    }
  };

  const handleEnableVault = async (migrateAndWipeServer: boolean) => {
    setVaultBusy(true);
    try {
      const token = getToken();
      if (!token) throw new Error("Not authenticated");

      let publicKeyPem = await getLocalPublicKeyPem();
      if (!publicKeyPem) {
        const generated = await generateVaultKeypair();
        publicKeyPem = generated.publicKeyPem;
      }

      if (migrateAndWipeServer) {
        const [serverTasks, serverMemories] = await Promise.all([
          fetchMeTasks(token),
          fetchMeMemories(token),
        ]);
        for (const t of serverTasks) {
          await saveLocalTask({ ...t, id: -Math.abs(t.id * 1000 + 1) });
        }
        for (const m of serverMemories) {
          await saveLocalMemory({ ...m, id: -Math.abs(m.id * 1000 + 2) });
        }
      }

      await registerVaultPublicKey(token, publicKeyPem, migrateAndWipeServer);
      setHasLocalKey(true);
      await loadAll();
      flash(
        "ok",
        migrateAndWipeServer
          ? "Local-First Vault enabled! Existing data moved to this device and wiped from server."
          : "Local-First Vault enabled! New Telegram extractions are now end-to-end sealed for this device."
      );
    } catch (err) {
      flash("err", err instanceof Error ? err.message : "Failed to enable vault");
    } finally {
      setVaultBusy(false);
    }
  };

  const handleDisableVault = async () => {
    setVaultBusy(true);
    try {
      const token = getToken();
      if (!token) throw new Error("Not authenticated");
      await disableVault(token);
      await loadAll();
      flash("ok", "Local-First Vault disabled (server storage resumed for new items).");
    } catch (err) {
      flash("err", err instanceof Error ? err.message : "Failed to disable vault");
    } finally {
      setVaultBusy(false);
    }
  };

  const handleSyncVault = async () => {
    setVaultBusy(true);
    try {
      const token = getToken();
      if (!token) throw new Error("Not authenticated");
      const res = await syncVaultFromServer(token);
      await loadAll();
      flash(
        "ok",
        `Synced ${res.syncedTasks} task(s) and ${res.syncedMemories} memory item(s) to this device (and deleted from server).`
      );
    } catch (err) {
      flash("err", err instanceof Error ? err.message : "Vault sync failed");
    } finally {
      setVaultBusy(false);
    }
  };

  const handleExportRecovery = async () => {
    try {
      const json = await exportVaultRecoveryBundle();
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `twinlabs-vault-recovery-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      flash("ok", "Recovery key & local vault backup downloaded. Keep this file safe!");
    } catch (err) {
      flash("err", err instanceof Error ? err.message : "Export failed");
    }
  };

  const handleImportRecovery = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setVaultBusy(true);
    try {
      const text = await file.text();
      const res = await importVaultRecoveryBundle(text);
      const token = getToken();
      if (token) {
        await registerVaultPublicKey(token, res.publicKeyPem, false);
      }
      setHasLocalKey(true);
      await loadAll();
      flash(
        "ok",
        `Restored vault key, ${res.tasksRestored} task(s), and ${res.memoriesRestored} memory item(s).`
      );
    } catch (err) {
      flash("err", err instanceof Error ? err.message : "Import failed");
    } finally {
      setVaultBusy(false);
      if (importInputRef.current) importInputRef.current.value = "";
    }
  };

  const handleSaveChannelConfig = async (next: ChannelConfig) => {
    setTelegramConfig(next);
    try {
      const token = getToken();
      if (!token) return;
      await updateAutoReplyConfig(token, next);
      flash("ok", "Telegram auto-reply settings updated.");
    } catch (err) {
      flash("err", err instanceof Error ? err.message : "Failed to update channel config");
    }
  };

  const handleToggleChatMute = async (chat: TelegramChatRecord) => {
    try {
      const token = getToken();
      if (!token) return;
      const updated = await updateTelegramChat(token, chat.id, !chat.muted);
      setTelegramChats((prev) => prev.map((c) => (c.id === chat.id ? updated : c)));
    } catch (err) {
      flash("err", err instanceof Error ? err.message : "Failed to update group");
    }
  };

  const handleScheduleLora = async () => {
    try {
      const token = getToken();
      if (!token) return;
      const updated = await scheduleLoraTraining(token);
      setLora(updated);
      flash("ok", updated.notes || "Personalized LoRA adapter training scheduled.");
    } catch (err) {
      flash("err", err instanceof Error ? err.message : "Failed to schedule LoRA");
    }
  };

  const handleDownloadLoraDataset = async () => {
    try {
      const token = getToken();
      if (!token) return;
      const jsonl = await downloadLoraDataset(token);
      const blob = new Blob([jsonl], { type: "application/x-ndjson" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${profile?.username ?? "twinlabs"}_lora_chatml.jsonl`;
      a.click();
      URL.revokeObjectURL(url);
      flash("ok", "Downloaded ChatML JSONL dataset ready for Unsloth / Together / Fireworks LoRA fine-tuning.");
    } catch (err) {
      flash("err", err instanceof Error ? err.message : "Dataset export failed");
    }
  };

  const handleWipeServer = async () => {
    if (!window.confirm("Permanently wipe all tasks, memories, and relay items stored on the server?")) {
      return;
    }
    setWiping(true);
    try {
      const token = getToken();
      if (!token) return;
      await wipeServerData(token);
      await loadAll();
      flash("ok", "All server-side data has been permanently wiped.");
    } catch (err) {
      flash("err", err instanceof Error ? err.message : "Failed to wipe data");
    } finally {
      setWiping(false);
    }
  };

  const cardCls =
    "rounded-2xl border bg-white border-white/10 bg-[#0D0F14] p-6 space-y-5 ";
  const inputCls =
    "w-full rounded-xl px-4 py-2.5 text-sm font-medium outline-none border placeholder-stone-400 bg-[#11131A] border-white/15 text-zinc-100 focus:border-indigo-500";

  return (
    <div className="min-h-full bg-[#070708] p-6 lg:p-8 space-y-7 transition-colors duration-200">
      <FadeUp>
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white">
            Settings & Privacy Vault
          </h1>
          <p className="text-sm font-medium text-zinc-400 mt-1.5">
            Control your Local-First Encryption Vault, AI Twin persona, Telegram groups, and LoRA training.
          </p>
        </div>
      </FadeUp>

      {notice && (
        <div
          className={`flex items-center gap-2.5 px-4 py-3 rounded-xl border text-sm font-semibold ${
            notice.type === "ok"
              ? "bg-emerald-50 bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
              : "bg-rose-50 bg-rose-500/10 border-rose-500/25 text-rose-300"
          }`}
        >
          {notice.type === "ok" ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          {notice.text}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {[...Array(4)].map((_, i) => (
            <div
              key={i}
              className="h-64 rounded-2xl border border-white/10 bg-[#0D0F14] animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* 1. Hybrid Local-First Vault */}
          <FadeUp delay={0.04}>
            <div className={cardCls}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
                    <Lock size={20} />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-white">
                      Local-First Encryption Vault
                    </h2>
                    <p className="text-xs text-zinc-400">
                      RSA-2048 + AES-256-GCM. Private key never leaves this device.
                    </p>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider border ${
                    vaultStatus?.vault_enabled
                      ? "bg-emerald-50 bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                      : "bg-stone-100 bg-[#11131A] text-zinc-400 border-white/15"
                  }`}
                >
                  {vaultStatus?.vault_enabled ? "Active" : "Off"}
                </span>
              </div>

              <p className="text-xs leading-relaxed text-zinc-400">
                When enabled, incoming Telegram extractions are sealed with your public key into a temporary
                relay queue. Your browser decrypts them into local IndexedDB and immediately deletes them
                from our server.
              </p>

              <div className="flex flex-wrap gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-lg bg-[#11131A] text-zinc-300 font-semibold">
                  Device Key: {hasLocalKey ? "Present" : "Not Generated"}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-[#11131A] text-zinc-300 font-semibold">
                  Pending Encrypted Relay: {vaultStatus?.pending_count ?? 0}
                </span>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-1">
                {!vaultStatus?.vault_enabled ? (
                  <>
                    <button
                      disabled={vaultBusy}
                      onClick={() => handleEnableVault(true)}
                      className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors"
                    >
                      Enable Vault & Move Data Local
                    </button>
                    <button
                      disabled={vaultBusy}
                      onClick={() => handleEnableVault(false)}
                      className="px-4 py-2 rounded-xl text-xs font-bold border border-white/15 text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
                    >
                      Enable for New Items Only
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      disabled={vaultBusy}
                      onClick={handleSyncVault}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-white text-[#070708] hover:bg-zinc-200 disabled:opacity-50"
                    >
                      <RefreshCw size={13} className={vaultBusy ? "animate-spin" : ""} />
                      Sync & Decrypt Now
                    </button>
                    <button
                      disabled={vaultBusy}
                      onClick={handleDisableVault}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold border border-white/15 text-zinc-300 hover:bg-zinc-800"
                    >
                      Pause Vault Mode
                    </button>
                  </>
                )}
              </div>

              <div className="flex flex-wrap gap-2.5 pt-2 border-t border-white/10">
                <button
                  onClick={handleExportRecovery}
                  disabled={!hasLocalKey}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-white/15 text-zinc-300 hover:bg-zinc-800 disabled:opacity-40"
                >
                  <Download size={13} /> Export Recovery Backup
                </button>
                <button
                  onClick={() => importInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-white/15 text-zinc-300 hover:bg-zinc-800"
                >
                  <Upload size={13} /> Restore Backup
                </button>
                <input
                  ref={importInputRef}
                  type="file"
                  accept="application/json"
                  onChange={handleImportRecovery}
                  className="hidden"
                />
              </div>
            </div>
          </FadeUp>

          {/* 2. AI Twin Persona & Notifications */}
          <FadeUp delay={0.08}>
            <form onSubmit={handleSaveProfile} className={cardCls}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center">
                  <UserIcon size={20} />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white">
                    AI Twin Persona & Digests
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Personalize how your twin represents you in replies and summaries.
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-zinc-500 mb-1">
                    Display Name
                  </label>
                  <input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder={profile?.username ?? "Your name"}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-zinc-500 mb-1">
                    Role & Tone Bio
                  </label>
                  <textarea
                    rows={2}
                    value={personaBio}
                    onChange={(e) => setPersonaBio(e.target.value)}
                    placeholder="e.g., CS student & startup founder. Keep replies short, friendly, and action-oriented."
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-zinc-500 mb-1">
                    WhatsApp Phone Number (E.164 digits, e.g. 919876543210)
                  </label>
                  <input
                    value={whatsappPhone}
                    onChange={(e) => setWhatsappPhone(e.target.value)}
                    placeholder="Forward WhatsApp texts & voice notes to your TwinLabs WhatsApp bot"
                    className={inputCls}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 text-xs font-semibold text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(profile?.daily_digest_enabled)}
                    onChange={(e) => handleToggleProfileFlag("daily_digest_enabled", e.target.checked)}
                    className="rounded accent-indigo-600"
                  />
                  <Bell size={13} /> Daily Telegram Task Digest (08:00 UTC)
                </label>

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-white text-[#070708] hover:bg-zinc-200 disabled:opacity-50"
                >
                  {savingProfile ? "Saving..." : "Save Persona"}
                </button>
              </div>
            </form>
          </FadeUp>

          {/* 3. Telegram & Group Chats */}
          <FadeUp delay={0.12}>
            <div className={cardCls}>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-400 flex items-center justify-center">
                    <MessageSquare size={20} />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-white">
                      Telegram & Group Chats
                    </h2>
                    <p className="text-xs text-zinc-400">
                      {profile?.telegram_connected
                        ? "Connected — add the bot to any group and send /link."
                        : "Not connected yet."}
                    </p>
                  </div>
                </div>
                <TelegramConnectButton token={getToken() ?? ""} />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-1 border-t border-white/10">
                <label className="flex items-center gap-2 text-xs font-semibold text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={telegramConfig.auto_reply_enabled}
                    onChange={(e) =>
                      handleSaveChannelConfig({
                        ...telegramConfig,
                        auto_reply_enabled: e.target.checked,
                      })
                    }
                    className="rounded accent-indigo-600"
                  />
                  Auto-reply on direct messages & @mentions
                </label>

                <label className="flex items-center gap-2 text-xs font-semibold text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={telegramConfig.draft_mode_enabled ?? true}
                    onChange={(e) =>
                      handleSaveChannelConfig({
                        ...telegramConfig,
                        draft_mode_enabled: e.target.checked,
                      })
                    }
                    className="rounded accent-amber-600"
                  />
                  Draft-and-Approve Mode (review before sending)
                </label>

                <label className="flex items-center gap-2 text-xs font-semibold text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(profile?.bot_paused)}
                    onChange={(e) => handleToggleProfileFlag("bot_paused", e.target.checked)}
                    className="rounded accent-rose-600"
                  />
                  Pause Bot
                </label>
              </div>

              <div className="space-y-2">
                <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                  Linked Group Chats ({telegramChats.length})
                </p>
                {telegramChats.length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    No groups linked yet. Add your bot to a Telegram group and send a message or <code>/link</code>.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {telegramChats.map((chat) => (
                      <div
                        key={chat.id}
                        className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#11131A] border border-white/10"
                      >
                        <span className="text-xs font-semibold text-zinc-200 truncate">
                          {chat.chat_title || chat.chat_id}
                        </span>
                        <button
                          onClick={() => handleToggleChatMute(chat)}
                          className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase ${
                            chat.muted
                              ? "bg-stone-200 bg-zinc-700 text-zinc-300"
                              : "bg-emerald-50 bg-emerald-500/10 text-emerald-400"
                          }`}
                        >
                          {chat.muted ? <VolumeX size={11} /> : <Volume2 size={11} />}
                          {chat.muted ? "Muted" : "Listening"}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </FadeUp>

          {/* 4. LoRA Personalization & Data Control */}
          <FadeUp delay={0.16}>
            <div className={cardCls}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-violet-500/10 text-violet-400 flex items-center justify-center">
                  <Cpu size={20} />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white">
                    LoRA Style Adapter & Data Control
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Train a personalized adapter on your writing style or wipe server data.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#11131A] border border-white/10 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-zinc-200">
                    Adapter Status:{" "}
                    <span className="uppercase text-violet-400">
                      {lora?.status ?? "none"}
                    </span>
                  </p>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Examples used: {lora?.examples_used ?? 0}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={handleDownloadLoraDataset}
                    className="flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold border border-white/15 text-zinc-200 hover:bg-zinc-800"
                  >
                    <Download size={12} /> ChatML JSONL
                  </button>
                  <button
                    onClick={handleScheduleLora}
                    className="px-3.5 py-2 rounded-xl text-xs font-bold bg-white text-[#070708] hover:bg-zinc-200"
                  >
                    Export & Schedule LoRA
                  </button>
                </div>
              </div>

              <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <Shield size={14} className="text-rose-500" />
                  Wipe all server-side tasks, memories, and message payloads.
                </div>
                <button
                  onClick={handleWipeServer}
                  disabled={wiping}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border bg-rose-500/10 text-rose-400 border-rose-500/20 disabled:opacity-50"
                >
                  <Trash2 size={13} />
                  {wiping ? "Wiping..." : "Wipe Server Data"}
                </button>
              </div>
            </div>
          </FadeUp>
        </div>
      )}
      {!loading && (
        <FadeUp delay={0.2}>
          <DraftAndStyleStudio onNotice={flash} />
        </FadeUp>
      )}
    </div>
  );
}
