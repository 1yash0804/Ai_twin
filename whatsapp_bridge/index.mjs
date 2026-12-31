import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
} from "@whiskeysockets/baileys";
import pino from "pino";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AUTH_ROOT = path.join(__dirname, "auth_sessions");
fs.mkdirSync(AUTH_ROOT, { recursive: true });

function readBackendSecretFallback() {
  try {
    const envPath = path.join(__dirname, "..", "backend", ".env");
    if (!fs.existsSync(envPath)) return "";
    const content = fs.readFileSync(envPath, "utf-8");
    for (const line of content.split(/\r?\n/)) {
      const m = line.match(/^(WHATSAPP_BRIDGE_SECRET|SECRET_KEY)=(.+)$/);
      if (m) return m[2].trim().replace(/^["']|["']$/g, "");
    }
  } catch {
    // ignore
  }
  return "";
}

const PORT = Number(process.env.BRIDGE_PORT || 8010);
const HOST = process.env.BRIDGE_HOST || "127.0.0.1";
const BACKEND_URL = (process.env.BACKEND_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
const BRIDGE_SECRET = process.env.WHATSAPP_BRIDGE_SECRET || readBackendSecretFallback();

const logger = pino({ level: process.env.BRIDGE_LOG_LEVEL || "warn" });

/** @type {Map<string, any>} */
const sessions = new Map();

function safeKey(userId) {
  return String(userId).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
}

function secretMatches(provided) {
  if (!BRIDGE_SECRET) return true;
  if (!provided) return false;
  const a = Buffer.from(String(provided), "utf-8");
  const b = Buffer.from(String(BRIDGE_SECRET), "utf-8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function inferChatType(jid) {
  if (!jid) return "private";
  if (jid.endsWith("@g.us")) return "group";
  if (jid.endsWith("@newsletter")) return "channel";
  return "private";
}

function extractMessageText(msg) {
  const m = msg?.message;
  if (!m) return "";
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    m.documentMessage?.caption ||
    m.ephemeralMessage?.message?.conversation ||
    m.ephemeralMessage?.message?.extendedTextMessage?.text ||
    ""
  ).trim();
}

async function postToBackend(endpoint, payload) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    const resp = await fetch(`${BACKEND_URL}${endpoint}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Bridge-Secret": BRIDGE_SECRET,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!resp.ok) {
      logger.warn({ endpoint, status: resp.status }, "Backend internal POST failed");
    }
  } catch (err) {
    logger.warn({ endpoint, err: String(err) }, "Backend internal POST error");
  }
}

function upsertChat(state, chatId, title, explicitType) {
  if (!chatId || chatId === "status@broadcast" || chatId.endsWith("@broadcast")) return false;
  const chatType = explicitType || inferChatType(chatId);
  const existing = state.chats.get(chatId);
  const cleanTitle = (title || "").trim() || existing?.chat_title || chatId.split("@")[0];
  const changed = !existing || (title && existing.chat_title !== cleanTitle);
  state.chats.set(chatId, {
    chat_id: chatId,
    chat_title: cleanTitle,
    chat_type: chatType,
  });
  return changed;
}

async function flushChats(userId, state) {
  const list = Array.from(state.chats.values()).slice(0, 500);
  if (list.length === 0) return;
  for (let i = 0; i < list.length; i += 150) {
    await postToBackend("/internal/whatsapp-bridge/chats", {
      user_id: userId,
      chats: list.slice(i, i + 150),
    });
  }
}

async function startSession(userId) {
  const key = safeKey(userId);
  let state = sessions.get(userId);
  if (state?.starting) return state;

  if (!state) {
    state = {
      userId,
      status: "starting",
      qr: null,
      accountLabel: null,
      error: null,
      sock: null,
      starting: true,
      chats: new Map(),
      manualDisconnect: false,
    };
    sessions.set(userId, state);
  } else {
    state.starting = true;
    state.manualDisconnect = false;
    state.error = null;
  }

  const sessionDir = path.join(AUTH_ROOT, key);
  fs.mkdirSync(sessionDir, { recursive: true });

  try {
    const { state: authState, saveCreds } = await useMultiFileAuthState(sessionDir);
    const { version } = await fetchLatestBaileysVersion();

    const sock = makeWASocket({
      version,
      auth: authState,
      logger,
      browser: ["TwinLabs", "Chrome", "124.0.0"],
      printQRInTerminal: false,
      markOnlineOnConnect: false,
      syncFullHistory: true,
    });
    state.sock = sock;
    state.starting = false;

    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("connection.update", async (update) => {
      const { connection, lastDisconnect, qr } = update;
      if (qr) {
        state.status = "qr";
        state.qr = qr;
        state.error = null;
      }
      if (connection === "open") {
        state.status = "connected";
        state.qr = null;
        state.error = null;
        state.accountLabel = sock.user?.name || sock.user?.id?.split(":")[0] || "WhatsApp";
        try {
          const groups = await sock.groupFetchAllParticipating();
          for (const g of Object.values(groups || {})) {
            upsertChat(state, g.id, g.subject, "group");
          }
          await flushChats(userId, state);
        } catch (err) {
          logger.warn({ err: String(err) }, "Group sync skipped");
        }
      }
      if (connection === "close") {
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const loggedOut = statusCode === DisconnectReason.loggedOut;
        if (loggedOut || state.manualDisconnect) {
          state.status = "disconnected";
          state.qr = null;
          state.accountLabel = null;
          state.sock = null;
          if (loggedOut) {
            fs.rmSync(sessionDir, { recursive: true, force: true });
          }
        } else {
          state.status = "reconnecting";
          state.sock = null;
          setTimeout(() => {
            if (!state.manualDisconnect) void startSession(userId);
          }, 3000);
        }
      }
    });

    sock.ev.on("messaging-history.set", async ({ chats = [], contacts = [] }) => {
      let any = false;
      for (const c of contacts) {
        const name = c.notify || c.name || c.verifiedName;
        if (upsertChat(state, c.id, name, "private")) any = true;
      }
      for (const ch of chats) {
        const name = ch.name || ch.subject;
        if (upsertChat(state, ch.id, name)) any = true;
      }
      if (any) await flushChats(userId, state);
    });

    sock.ev.on("chats.upsert", async (chats = []) => {
      let any = false;
      for (const ch of chats) {
        if (upsertChat(state, ch.id, ch.name || ch.subject)) any = true;
      }
      if (any) await flushChats(userId, state);
    });

    sock.ev.on("contacts.upsert", async (contacts = []) => {
      let any = false;
      for (const c of contacts) {
        const name = c.notify || c.name || c.verifiedName;
        if (upsertChat(state, c.id, name, "private")) any = true;
      }
      if (any) await flushChats(userId, state);
    });

    sock.ev.on("contacts.set", async ({ contacts = [] } = {}) => {
      let any = false;
      for (const c of contacts) {
        const name = c.notify || c.name || c.verifiedName;
        if (upsertChat(state, c.id, name, "private")) any = true;
      }
      if (any) await flushChats(userId, state);
    });

    sock.ev.on("chats.set", async ({ chats = [] } = {}) => {
      let any = false;
      for (const ch of chats) {
        if (upsertChat(state, ch.id, ch.name || ch.subject)) any = true;
      }
      if (any) await flushChats(userId, state);
    });

    sock.ev.on("messages.upsert", async ({ messages = [], type }) => {
      if (type !== "notify") return;
      for (const msg of messages) {
        const chatId = msg.key?.remoteJid;
        if (!chatId || chatId === "status@broadcast" || chatId.endsWith("@broadcast")) continue;
        const text = extractMessageText(msg);
        if (!text) continue;

        const chatType = inferChatType(chatId);
        const senderName = msg.key?.fromMe ? "You" : msg.pushName || chatId.split("@")[0];
        const titleHint = chatType === "private" && !msg.key?.fromMe ? msg.pushName : undefined;
        const changed = upsertChat(state, chatId, titleHint, chatType);
        if (changed) {
          await flushChats(userId, state);
        }

        const chatTitle = state.chats.get(chatId)?.chat_title || chatId.split("@")[0];
        await postToBackend("/internal/whatsapp-bridge/message", {
          user_id: userId,
          chat_id: chatId,
          chat_title: chatTitle,
          chat_type: chatType,
          sender_name: senderName,
          text,
          message_id: msg.key?.id || `${Date.now()}`,
        });
      }
    });
  } catch (err) {
    state.starting = false;
    state.status = "error";
    state.error = String(err);
    logger.error({ userId, err: String(err) }, "Failed to start WhatsApp session");
  }

  return state;
}

async function disconnectSession(userId) {
  const key = safeKey(userId);
  const state = sessions.get(userId);
  if (state) {
    state.manualDisconnect = true;
    try {
      await state.sock?.logout();
    } catch {
      try {
        state.sock?.end(undefined);
      } catch {
        // ignore
      }
    }
    state.sock = null;
    state.status = "disconnected";
    state.qr = null;
    state.accountLabel = null;
    state.chats.clear();
  }
  const sessionDir = path.join(AUTH_ROOT, key);
  fs.rmSync(sessionDir, { recursive: true, force: true });
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf-8").trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res, statusCode, data) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${HOST}:${PORT}`);

  if (url.pathname === "/health" && req.method === "GET") {
    return sendJson(res, 200, {
      status: "active",
      service: "twinlabs-whatsapp-bridge",
      active_sessions: sessions.size,
    });
  }

  if (!secretMatches(req.headers["x-bridge-secret"])) {
    return sendJson(res, 403, { detail: "Invalid bridge secret" });
  }

  try {
    if (url.pathname === "/status" && req.method === "GET") {
      const userId = url.searchParams.get("user_id") || "";
      const state = sessions.get(userId);
      return sendJson(res, 200, {
        bridge_online: true,
        status: state?.status || "disconnected",
        qr: state?.qr || null,
        account_label: state?.accountLabel || null,
        discovered_chats: state?.chats?.size || 0,
        error: state?.error || null,
      });
    }

    if (url.pathname === "/connect" && req.method === "POST") {
      const { user_id: userId } = await readJsonBody(req);
      if (!userId) return sendJson(res, 400, { detail: "user_id is required" });
      const state = await startSession(userId);
      return sendJson(res, 200, {
        bridge_online: true,
        status: state.status,
        qr: state.qr,
        account_label: state.accountLabel,
      });
    }

    if (url.pathname === "/sync-chats" && req.method === "POST") {
      const { user_id: userId } = await readJsonBody(req);
      const state = sessions.get(userId);
      if (!state || state.status !== "connected") {
        return sendJson(res, 200, { chats: [] });
      }
      try {
        const groups = await state.sock?.groupFetchAllParticipating();
        for (const g of Object.values(groups || {})) {
          upsertChat(state, g.id, g.subject, "group");
        }
      } catch {
        // ignore transient group fetch errors
      }
      await flushChats(userId, state);
      return sendJson(res, 200, { chats: Array.from(state.chats.values()) });
    }

    if (url.pathname === "/disconnect" && req.method === "POST") {
      const { user_id: userId } = await readJsonBody(req);
      if (!userId) return sendJson(res, 400, { detail: "user_id is required" });
      await disconnectSession(userId);
      return sendJson(res, 200, { status: "disconnected" });
    }

    return sendJson(res, 404, { detail: "Not found" });
  } catch (err) {
    logger.error({ path: url.pathname, err: String(err) }, "Bridge request error");
    return sendJson(res, 500, { detail: String(err) });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[whatsapp-bridge] Listening on http://${HOST}:${PORT} (backend: ${BACKEND_URL})`);
  try {
    const entries = fs.readdirSync(AUTH_ROOT, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const credsPath = path.join(AUTH_ROOT, entry.name, "creds.json");
      if (fs.existsSync(credsPath)) {
        console.log(`[whatsapp-bridge] Auto-restoring linked session for '${entry.name}'`);
        void startSession(entry.name);
      }
    }
  } catch (err) {
    logger.warn({ err: String(err) }, "Session auto-restore skipped");
  }
});
