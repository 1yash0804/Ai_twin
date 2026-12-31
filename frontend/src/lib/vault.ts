import {
  ackVaultItems,
  fetchPendingVaultItems,
  type EncryptedRelayItem,
  type Memory,
  type Task,
} from "./api";

const DB_NAME = "twinlabs_local_vault";
const DB_VERSION = 1;
const STORE_KEYS = "keys";
const STORE_TASKS = "tasks";
const STORE_MEMORIES = "memories";

function openVaultDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      reject(new Error("IndexedDB is not available in this environment"));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_KEYS)) {
        db.createObjectStore(STORE_KEYS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_TASKS)) {
        db.createObjectStore(STORE_TASKS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_MEMORIES)) {
        db.createObjectStore(STORE_MEMORIES, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function idbGet<T>(storeName: string, key: IDBValidKey): Promise<T | undefined> {
  return openVaultDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, "readonly");
        const req = tx.objectStore(storeName).get(key);
        req.onsuccess = () => resolve(req.result as T | undefined);
        req.onerror = () => reject(req.error);
      })
  );
}

function idbGetAll<T>(storeName: string): Promise<T[]> {
  return openVaultDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, "readonly");
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => resolve((req.result as T[]) ?? []);
        req.onerror = () => reject(req.error);
      })
  );
}

function idbPut<T>(storeName: string, value: T): Promise<void> {
  return openVaultDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, "readwrite");
        tx.objectStore(storeName).put(value);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      })
  );
}

function idbDelete(storeName: string, key: IDBValidKey): Promise<void> {
  return openVaultDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, "readwrite");
        tx.objectStore(storeName).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      })
  );
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

function base64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const binary = window.atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function spkiToPem(spki: ArrayBuffer): string {
  const b64 = arrayBufferToBase64(spki);
  const lines = b64.match(/.{1,64}/g) ?? [b64];
  return `-----BEGIN PUBLIC KEY-----\n${lines.join("\n")}\n-----END PUBLIC KEY-----`;
}

type StoredKeyRecord = {
  id: "primary";
  publicKeyPem: string;
  privateKeyJwk: JsonWebKey;
  createdAt: string;
};

export async function generateVaultKeypair(): Promise<{ publicKeyPem: string }> {
  const keypair = await window.crypto.subtle.generateKey(
    {
      name: "RSA-OAEP",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["encrypt", "decrypt"]
  );

  const spki = await window.crypto.subtle.exportKey("spki", keypair.publicKey);
  const privateKeyJwk = await window.crypto.subtle.exportKey("jwk", keypair.privateKey);
  const publicKeyPem = spkiToPem(spki);

  const record: StoredKeyRecord = {
    id: "primary",
    publicKeyPem,
    privateKeyJwk,
    createdAt: new Date().toISOString(),
  };
  await idbPut(STORE_KEYS, record);
  return { publicKeyPem };
}

export async function hasLocalVaultKey(): Promise<boolean> {
  try {
    const rec = await idbGet<StoredKeyRecord>(STORE_KEYS, "primary");
    return Boolean(rec?.privateKeyJwk);
  } catch {
    return false;
  }
}

export async function getLocalPublicKeyPem(): Promise<string | null> {
  const rec = await idbGet<StoredKeyRecord>(STORE_KEYS, "primary");
  return rec?.publicKeyPem ?? null;
}

async function importPrivateKey(jwk: JsonWebKey): Promise<CryptoKey> {
  return window.crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSA-OAEP", hash: "SHA-256" },
    false,
    ["decrypt"]
  );
}

export async function decryptRelayItem(
  item: EncryptedRelayItem
): Promise<Record<string, unknown>> {
  const rec = await idbGet<StoredKeyRecord>(STORE_KEYS, "primary");
  if (!rec?.privateKeyJwk) {
    throw new Error("No local vault private key found on this device");
  }

  const privateKey = await importPrivateKey(rec.privateKeyJwk);
  const wrappedKey = base64ToUint8Array(item.encrypted_key);
  const rawAesKey = await window.crypto.subtle.decrypt(
    { name: "RSA-OAEP" },
    privateKey,
    wrappedKey
  );

  const aesKey = await window.crypto.subtle.importKey(
    "raw",
    rawAesKey,
    { name: "AES-GCM" },
    false,
    ["decrypt"]
  );

  const iv = base64ToUint8Array(item.iv);
  const ciphertext = base64ToUint8Array(item.ciphertext);
  const plaintextBuf = await window.crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    aesKey,
    ciphertext
  );

  const decoded = new TextDecoder().decode(plaintextBuf);
  return JSON.parse(decoded) as Record<string, unknown>;
}

// ─── Local IndexedDB CRUD ─────────────────────────────────────────────────────

export async function getLocalTasks(): Promise<Task[]> {
  try {
    const items = await idbGetAll<Task>(STORE_TASKS);
    return items.sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  } catch {
    return [];
  }
}

export async function saveLocalTask(task: Task): Promise<void> {
  await idbPut(STORE_TASKS, task);
}

export async function updateLocalTask(
  id: number,
  patch: Partial<Task>
): Promise<Task | null> {
  const existing = await idbGet<Task>(STORE_TASKS, id);
  if (!existing) return null;
  const updated = { ...existing, ...patch };
  await idbPut(STORE_TASKS, updated);
  return updated;
}

export async function deleteLocalTask(id: number): Promise<void> {
  await idbDelete(STORE_TASKS, id);
}

export async function getLocalMemories(): Promise<Memory[]> {
  try {
    const items = await idbGetAll<Memory>(STORE_MEMORIES);
    return items.sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  } catch {
    return [];
  }
}

export async function saveLocalMemory(memory: Memory): Promise<void> {
  await idbPut(STORE_MEMORIES, memory);
}

export async function deleteLocalMemory(id: number): Promise<void> {
  await idbDelete(STORE_MEMORIES, id);
}

export async function exportVaultRecoveryBundle(): Promise<string> {
  const key = await idbGet<StoredKeyRecord>(STORE_KEYS, "primary");
  const tasks = await getLocalTasks();
  const memories = await getLocalMemories();
  return JSON.stringify(
    {
      version: 1,
      exported_at: new Date().toISOString(),
      key,
      tasks,
      memories,
    },
    null,
    2
  );
}

export async function importVaultRecoveryBundle(rawJson: string): Promise<{
  publicKeyPem: string;
  tasksRestored: number;
  memoriesRestored: number;
}> {
  const parsed = JSON.parse(rawJson) as {
    key?: StoredKeyRecord;
    tasks?: Task[];
    memories?: Memory[];
  };
  if (!parsed.key?.privateKeyJwk || !parsed.key?.publicKeyPem) {
    throw new Error("Invalid recovery bundle: missing keypair");
  }
  await idbPut(STORE_KEYS, parsed.key);
  let tasksRestored = 0;
  for (const t of parsed.tasks ?? []) {
    await idbPut(STORE_TASKS, t);
    tasksRestored++;
  }
  let memoriesRestored = 0;
  for (const m of parsed.memories ?? []) {
    await idbPut(STORE_MEMORIES, m);
    memoriesRestored++;
  }
  return {
    publicKeyPem: parsed.key.publicKeyPem,
    tasksRestored,
    memoriesRestored,
  };
}

// ─── Sync Encrypted Relay Items → Local IndexedDB → Delete on Server ──────────

export async function syncVaultFromServer(token: string): Promise<{
  syncedTasks: number;
  syncedMemories: number;
  failed: number;
}> {
  const hasKey = await hasLocalVaultKey();
  if (!hasKey) {
    return { syncedTasks: 0, syncedMemories: 0, failed: 0 };
  }

  const pending = await fetchPendingVaultItems(token);
  if (!pending.length) {
    return { syncedTasks: 0, syncedMemories: 0, failed: 0 };
  }

  const ackIds: number[] = [];
  let syncedTasks = 0;
  let syncedMemories = 0;
  let failed = 0;

  for (const item of pending) {
    try {
      const data = await decryptRelayItem(item);
      if (item.item_type === "task") {
        const localTask: Task = {
          id: -Math.abs(Date.now() * 1000 + item.id),
          user_id: "local",
          title: (data.title as string) ?? null,
          description: String(data.description ?? ""),
          status: String(data.status ?? "pending"),
          due_date: (data.due_date as string) ?? null,
          priority: (data.priority as "low" | "medium" | "high") ?? "medium",
          confidence_score: Number(data.confidence_score ?? 0.8),
          source: String(data.source ?? item.source),
          created_at: String(data.created_at ?? item.created_at),
        };
        await saveLocalTask(localTask);
        syncedTasks++;
      } else if (item.item_type === "memory") {
        const localMem: Memory = {
          id: -Math.abs(Date.now() * 1000 + item.id),
          user_id: "local",
          text: String(data.text ?? ""),
          source: String(data.source ?? item.source),
          created_at: String(data.created_at ?? item.created_at),
        };
        await saveLocalMemory(localMem);
        syncedMemories++;
      }
      ackIds.push(item.id);
    } catch {
      failed++;
    }
  }

  if (ackIds.length > 0) {
    await ackVaultItems(token, ackIds);
  }

  return { syncedTasks, syncedMemories, failed };
}

// ─── Client-Side BM25-Style Local RAG Retrieval ──────────────────────────────

const STOPWORDS = new Set([
  "the", "and", "for", "that", "this", "with", "have", "from", "what", "when",
  "where", "who", "how", "why", "are", "was", "were", "you", "your", "about",
  "can", "will", "should", "would", "could", "tell", "show", "give", "any",
  "did", "does", "not", "but", "into", "over", "also", "just", "now", "today",
]);

function tokenizeForRank(text: string): string[] {
  return (text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !STOPWORDS.has(tok));
}

/**
 * Ranks local tasks and memories against a user query using lightweight
 * client-side BM25 scoring with a gentle recency tie-breaker.
 */
export function rankLocalContext(
  query: string,
  tasks: Task[],
  memories: Memory[],
  limit = 10
): string[] {
  const docs: Array<{ text: string; tokens: string[]; createdAt: number }> = [
    ...tasks.map((t) => {
      const label = `Pending Task: ${t.title ?? t.description}${
        t.due_date ? ` (due ${t.due_date})` : ""
      } [${t.priority} priority]`;
      return {
        text: label,
        tokens: tokenizeForRank(`${t.title ?? ""} ${t.description} ${t.due_date ?? ""}`),
        createdAt: new Date(t.created_at).getTime() || 0,
      };
    }),
    ...memories.map((m) => ({
      text: m.text,
      tokens: tokenizeForRank(m.text),
      createdAt: new Date(m.created_at).getTime() || 0,
    })),
  ];

  if (docs.length === 0) return [];
  const qTokens = tokenizeForRank(query);
  if (qTokens.length === 0) {
    return docs
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit)
      .map((d) => d.text);
  }

  const N = docs.length;
  const avgdl =
    docs.reduce((sum, d) => sum + d.tokens.length, 0) / Math.max(N, 1) || 1;
  const df = new Map<string, number>();
  for (const d of docs) {
    const unique = new Set(d.tokens);
    unique.forEach((tok) => df.set(tok, (df.get(tok) ?? 0) + 1));
  }

  const k1 = 1.5;
  const b = 0.75;
  const maxTime = Math.max(...docs.map((d) => d.createdAt), 1);

  const scored = docs.map((d) => {
    const tf = new Map<string, number>();
    for (const tok of d.tokens) {
      tf.set(tok, (tf.get(tok) ?? 0) + 1);
    }
    let score = 0;
    for (const qt of qTokens) {
      const freq = tf.get(qt) ?? 0;
      if (!freq) continue;
      const docFreq = df.get(qt) ?? 0;
      const idf = Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5));
      const denom = freq + k1 * (1 - b + (b * d.tokens.length) / avgdl);
      score += idf * ((freq * (k1 + 1)) / denom);
    }
    const recencyBoost = (d.createdAt / maxTime) * 0.15;
    return { text: d.text, total: score + recencyBoost };
  });

  return scored
    .sort((a, b) => b.total - a.total)
    .slice(0, limit)
    .map((item) => item.text);
}
