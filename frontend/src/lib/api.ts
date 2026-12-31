const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

// ─── Response Types ───────────────────────────────────────────────────────────

export type LoginResponse = {
  access_token: string;
  token_type: string;
};

export type UserCreatePayload = {
  username: string;
  email: string;
  password: string;
  is_active?: boolean;
};

export type DailySeries = {
  labels: string[];
  messages: number[];
  tasks: number[];
  memories: number[];
  signals: number[];
};

export type StatsResponse = {
  messages_responded: number;
  tasks_extracted: number;
  memories_created: number;
  daily_series?: DailySeries;
};

export type ActivityItem = {
  id: string;
  type: "memory" | "task";
  text: string;
  created_at: string;
  source: string;
  status?: string;
};

export type TelegramMessage = {
  id: number;
  external_message_id: string;
  source: string;
  raw_payload: string;
  created_at: string;
};

export type TelegramTask = {
  id: number;
  title?: string | null;
  description: string;
  due_date?: string | null;
  priority: "low" | "medium" | "high";
  confidence_score: number;
  created_at: string;
};

export type TelegramMemory = {
  id: number;
  text: string;
  created_at: string;
};

export type TelegramOverviewResponse = {
  messages: TelegramMessage[];
  tasks: TelegramTask[];
  memories: TelegramMemory[];
};

export type Task = {
  id: number;
  user_id: string;
  title?: string | null;
  description: string;
  status: string;
  due_date?: string | null;
  priority: "low" | "medium" | "high";
  confidence_score: number;
  source?: string | null;
  created_at: string;
};

export type Memory = {
  id: number;
  user_id: string;
  text: string;
  source: string;
  created_at: string;
};

export type TaskCreatePayload = {
  title: string;
  description: string;
  priority?: "low" | "medium" | "high";
  due_date?: string | null;
};

// ─── OTP Types ────────────────────────────────────────────────────────────────

export type SignupOtpRequestPayload = {
  username: string;
  email: string;
  password: string;
};

export type OtpSentResponse = {
  status: string;
  email?: string;
  username?: string;
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

const DEFAULT_TIMEOUT_MS = 15000;
const CHAT_TIMEOUT_MS = 60000;

async function fetchWithTimeout(
  input: string,
  init: RequestInit = {},
  timeoutMs: number = DEFAULT_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, {
      ...init,
      credentials: init.credentials ?? "include",
      signal: init.signal ?? controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(`Request timed out after ${Math.round(timeoutMs / 1000)}s`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function parseJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const fallback = `Request failed with status ${response.status}`;
    let detail: string | undefined;
    try {
      const data = (await response.json()) as { detail?: string };
      detail = data.detail;
    } catch {
      // response body wasn't JSON
    }
    throw new Error(detail ?? fallback);
  }
  return (await response.json()) as T;
}

// ─── Auth ─────────────────────────────────────────────────────────────────────

/** Legacy direct signup — no OTP. Kept for backward compat. */
export async function createUser(payload: UserCreatePayload) {
  const response = await fetchWithTimeout(`${API_BASE_URL}/users/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...payload, is_active: payload.is_active ?? true }),
  });
  return parseJson(response);
}

/** Legacy direct login — no OTP. */
export async function login(username: string, password: string): Promise<LoginResponse> {
  const body = new URLSearchParams();
  body.set("username", username);
  body.set("password", password);

  const response = await fetchWithTimeout(`${API_BASE_URL}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  return parseJson<LoginResponse>(response);
}

/** 1-Click Recruiter/Guest Demo Login — provisions seeded workspace. */
export async function loginDemo(): Promise<LoginResponse & { username: string }> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/auth/demo`, {
    method: "POST",
  });
  return parseJson<LoginResponse & { username: string }>(response);
}

/** Clears the HttpOnly auth cookie on the backend. */
export async function logout(): Promise<void> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/auth/logout`, {
    method: "POST",
  });
  if (!response.ok) throw new Error("Could not sign out");
}

// ─── Signup OTP ───────────────────────────────────────────────────────────────

/** Step 1: Submit signup details — triggers OTP email. */
export async function requestSignupOtp(
  payload: SignupOtpRequestPayload
): Promise<OtpSentResponse> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/auth/request-signup-otp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJson<OtpSentResponse>(response);
}

/** Step 2: Verify signup OTP — creates the user account. */
export async function verifySignupOtp(email: string, otp: string) {
  const response = await fetchWithTimeout(`${API_BASE_URL}/auth/verify-signup-otp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, otp }),
  });
  return parseJson(response);
}

// ─── Login OTP ────────────────────────────────────────────────────────────────

/** Step 1: Validate credentials — triggers OTP email. */
export async function requestLoginOtp(
  username: string,
  password: string
): Promise<OtpSentResponse> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/auth/request-login-otp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  return parseJson<OtpSentResponse>(response);
}

/** Step 2: Verify login OTP — returns access token. */
export async function verifyLoginOtp(
  username: string,
  otp: string
): Promise<LoginResponse> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/auth/verify-login-otp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, otp }),
  });
  return parseJson<LoginResponse>(response);
}

// ─── Dashboard Data ───────────────────────────────────────────────────────────

export async function fetchMeStats(token: string): Promise<StatsResponse> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/stats`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  return parseJson<StatsResponse>(response);
}

export async function fetchMeActivities(token: string): Promise<ActivityItem[]> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/activities`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  return parseJson<ActivityItem[]>(response);
}

export async function fetchMeTasks(token: string): Promise<Task[]> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/tasks`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  return parseJson<Task[]>(response);
}

export async function createTask(
  token: string,
  payload: TaskCreatePayload,
  idempotencyKey?: string
): Promise<Task> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/tasks`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      "Idempotency-Key": idempotencyKey ?? generateIdempotencyKey(),
    },
    body: JSON.stringify(payload),
  });
  return parseJson<Task>(response);
}

export async function fetchMeMemories(token: string, limit?: number): Promise<Memory[]> {
  const query = limit ? "?limit=" + limit : "";
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/memories${query}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  return parseJson<Memory[]>(response);
}

export async function fetchTelegramOverview(token: string): Promise<TelegramOverviewResponse> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/telegram/overview`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  return parseJson<TelegramOverviewResponse>(response);
}

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export type ChatResponse = {
  response: string;
  intent: string;
  used_model: string;
};

export type UserProfile = {
  id: number;
  username: string;
  email: string;
  is_active: boolean;
  display_name?: string | null;
  persona_bio?: string | null;
  bot_paused: boolean;
  daily_digest_enabled: boolean;
  vault_enabled: boolean;
  telegram_connected: boolean;
  whatsapp_phone?: string | null;
};

export type ProfileUpdatePayload = {
  display_name?: string | null;
  persona_bio?: string | null;
  bot_paused?: boolean;
  daily_digest_enabled?: boolean;
  whatsapp_phone?: string | null;
};

export type TaskUpdatePayload = {
  title?: string | null;
  description?: string;
  status?: string;
  priority?: "low" | "medium" | "high";
  due_date?: string | null;
};

export type ChannelConfig = {
  channel: string;
  auto_reply_enabled: boolean;
  draft_mode_enabled?: boolean;
  confidence_threshold: number;
};

export type PendingDraftReply = {
  id: number;
  user_id: string;
  channel: "telegram" | "whatsapp" | string;
  external_chat_id: string;
  sender_name: string;
  chat_title?: string | null;
  inbound_text: string;
  draft_reply: string;
  status: "pending" | "sent" | "rejected" | string;
  created_at: string;
  resolved_at?: string | null;
};

export type StyleSample = {
  id: number;
  user_id: string;
  channel: string;
  context_prompt: string;
  user_reply: string;
  created_at: string;
};

export type LoraStatus = {
  status: string;
  adapter_name?: string | null;
  last_trained_at?: string | null;
  examples_used: number;
  notes?: string | null;
};

export type VaultStatus = {
  vault_enabled: boolean;
  has_public_key: boolean;
  pending_count: number;
};

export type EncryptedRelayItem = {
  id: number;
  user_id: string;
  item_type: "task" | "memory";
  source: string;
  encrypted_key: string;
  iv: string;
  ciphertext: string;
  alg: string;
  created_at: string;
};

export type TelegramChatRecord = {
  id: number;
  user_id: string;
  chat_id: string;
  chat_title?: string | null;
  chat_type: string;
  muted: boolean;
  created_at: string;
};

export async function chatWithTwin(
  token: string,
  query: string,
  localContext?: string[]
): Promise<ChatResponse> {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/chat/`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        query,
        model_type: "general",
        local_context: localContext,
      }),
    },
    CHAT_TIMEOUT_MS
  );
  return parseJson<ChatResponse>(response);
}

/** SSE streaming chat with automatic fallback to standard POST /chat/. */
export async function streamChatWithTwin(
  token: string,
  query: string,
  localContext: string[] | undefined,
  onDelta: (delta: string) => void
): Promise<{ fullText: string; intent?: string }> {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/chat/stream`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        query,
        model_type: "general",
        local_context: localContext,
      }),
    },
    CHAT_TIMEOUT_MS
  );

  if (!response.ok || !response.body) {
    const fallback = await chatWithTwin(token, query, localContext);
    onDelta(fallback.response);
    return { fullText: fallback.response, intent: fallback.intent };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let fullText = "";
  let intent: string | undefined;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n\n");
    buffer = lines.pop() ?? "";

    for (const chunk of lines) {
      const dataLine = chunk
        .split("\n")
        .find((line) => line.startsWith("data: "));
      if (!dataLine) continue;
      try {
        const parsed = JSON.parse(dataLine.slice(6)) as {
          delta?: string;
          done?: boolean;
          intent?: string;
          error?: string;
        };
        if (parsed.error) {
          throw new Error(parsed.error);
        }
        if (parsed.delta) {
          fullText += parsed.delta;
          onDelta(parsed.delta);
        }
        if (parsed.done) {
          intent = parsed.intent;
        }
      } catch (err) {
        if (err instanceof Error && err.message && !err.message.includes("JSON")) {
          throw err;
        }
      }
    }
  }

  return { fullText, intent };
}

export async function updateTask(
  token: string,
  taskId: number,
  payload: TaskUpdatePayload
): Promise<Task> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/tasks/${taskId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  return parseJson<Task>(response);
}

export async function deleteTask(token: string, taskId: number): Promise<void> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/tasks/${taskId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  await parseJson(response);
}

export async function deleteMemory(token: string, memoryId: number): Promise<void> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/memories/${memoryId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  await parseJson(response);
}

export async function fetchMeProfile(token: string): Promise<UserProfile> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/profile`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  return parseJson<UserProfile>(response);
}

export async function updateMeProfile(
  token: string,
  payload: ProfileUpdatePayload
): Promise<UserProfile> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/profile`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  return parseJson<UserProfile>(response);
}

export async function wipeServerData(token: string): Promise<void> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/data`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  await parseJson(response);
}

export async function fetchAutoReplyConfig(
  token: string
): Promise<{ channels: ChannelConfig[] }> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/auto-reply`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  return parseJson<{ channels: ChannelConfig[] }>(response);
}

export async function updateAutoReplyConfig(
  token: string,
  payload: ChannelConfig
): Promise<ChannelConfig> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/auto-reply`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  return parseJson<ChannelConfig>(response);
}

export async function fetchLoraStatus(token: string): Promise<LoraStatus> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/lora`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  return parseJson<LoraStatus>(response);
}

export async function scheduleLoraTraining(token: string): Promise<LoraStatus> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/lora/schedule`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseJson<LoraStatus>(response);
}

export async function fetchVaultStatus(token: string): Promise<VaultStatus> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/vault/status`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  return parseJson<VaultStatus>(response);
}

export async function registerVaultPublicKey(
  token: string,
  publicKeyPem: string,
  wipeServerPlaintext = false
): Promise<{ status: string; vault_enabled: boolean }> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/vault/public-key`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      public_key_pem: publicKeyPem,
      wipe_server_plaintext: wipeServerPlaintext,
    }),
  });
  return parseJson<{ status: string; vault_enabled: boolean }>(response);
}

export async function disableVault(token: string): Promise<void> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/vault/disable`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  await parseJson(response);
}

export async function fetchPendingVaultItems(
  token: string
): Promise<EncryptedRelayItem[]> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/vault/pending`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  return parseJson<EncryptedRelayItem[]>(response);
}

export async function ackVaultItems(
  token: string,
  itemIds: number[]
): Promise<{ status: string; deleted: number }> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/vault/ack`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ item_ids: itemIds }),
  });
  return parseJson<{ status: string; deleted: number }>(response);
}

export type TelegramConnectLinkResponse = {
  link: string;
  group_picker_link: string;
  bot_username: string;
  expires_in: string;
};

export async function fetchTelegramConnectLink(
  token: string
): Promise<TelegramConnectLinkResponse> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/telegram/connect-link`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  return parseJson<TelegramConnectLinkResponse>(response);
}

export async function fetchTelegramChats(
  token: string
): Promise<TelegramChatRecord[]> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/telegram/chats`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  return parseJson<TelegramChatRecord[]>(response);
}

export async function updateTelegramChat(
  token: string,
  chatRecordId: number,
  muted: boolean
): Promise<TelegramChatRecord> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/telegram/chats/${chatRecordId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ muted }),
  });
  return parseJson<TelegramChatRecord>(response);
}

export async function fetchDrafts(token: string): Promise<PendingDraftReply[]> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/drafts`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  return parseJson<PendingDraftReply[]>(response);
}

export async function approveDraft(
  token: string,
  draftId: number,
  replyText?: string
): Promise<PendingDraftReply> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/drafts/${draftId}/approve`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ reply_text: replyText }),
  });
  return parseJson<PendingDraftReply>(response);
}

export async function rejectDraft(
  token: string,
  draftId: number
): Promise<PendingDraftReply> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/drafts/${draftId}/reject`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseJson<PendingDraftReply>(response);
}

export async function fetchStyleSamples(token: string): Promise<StyleSample[]> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/style-samples`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  return parseJson<StyleSample[]>(response);
}

export async function createStyleSample(
  token: string,
  payload: { channel?: string; context_prompt: string; user_reply: string }
): Promise<StyleSample> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/style-samples`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ channel: payload.channel ?? "telegram", ...payload }),
  });
  return parseJson<StyleSample>(response);
}

export async function deleteStyleSample(token: string, sampleId: number): Promise<void> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/style-samples/${sampleId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  await parseJson(response);
}

export async function downloadLoraDataset(token: string): Promise<string> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/lora/dataset`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`Failed to export LoRA dataset (${response.status})`);
  }
  return response.text();
}

export type UploadDocumentResponse = {
  status: string;
  task_id: string;
  filename: string;
  message: string;
};

export type MonitoredChat = {
  id: number;
  user_id: string;
  provider: "telegram_mtproto" | "whatsapp_bridge" | string;
  chat_id: string;
  chat_title?: string | null;
  chat_type: "private" | "group" | "channel" | string;
  enabled: boolean;
  last_message_at?: string | null;
  updated_at: string;
};

export type PersonalTelegramStatus = {
  configured: boolean;
  status: "disconnected" | "qr_pending" | "2fa_required" | "connected" | "error" | string;
  account_label?: string | null;
  qr_url?: string | null;
  error?: string | null;
};

export type PersonalWhatsAppStatus = {
  bridge_online: boolean;
  status: string;
  qr?: string | null;
  account_label?: string | null;
  discovered_chats?: number;
  error?: string | null;
};

export async function fetchPersonalChats(
  token: string,
  provider?: string
): Promise<MonitoredChat[]> {
  const qs = provider ? `?provider=${encodeURIComponent(provider)}` : "";
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/personal/chats${qs}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  return parseJson<MonitoredChat[]>(response);
}

export async function togglePersonalChat(
  token: string,
  chatRecordId: number,
  enabled: boolean
): Promise<MonitoredChat> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/personal/chats/${chatRecordId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ enabled }),
  });
  return parseJson<MonitoredChat>(response);
}

export async function addManualPersonalChat(
  token: string,
  payload: { provider?: string; phone: string; chat_title?: string }
): Promise<MonitoredChat> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/personal/chats/manual`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ provider: payload.provider ?? "whatsapp_bridge", ...payload }),
  });
  return parseJson<MonitoredChat>(response);
}

export async function fetchPersonalTelegramStatus(
  token: string
): Promise<PersonalTelegramStatus> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/personal/telegram/status`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  return parseJson<PersonalTelegramStatus>(response);
}

export async function startPersonalTelegramQr(
  token: string,
  payload: { api_id?: number; api_hash?: string } = {}
): Promise<PersonalTelegramStatus> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/personal/telegram/qr/start`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  return parseJson<PersonalTelegramStatus>(response);
}

export async function pollPersonalTelegramQr(
  token: string
): Promise<Omit<PersonalTelegramStatus, "configured">> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/personal/telegram/qr/status`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  return parseJson<Omit<PersonalTelegramStatus, "configured">>(response);
}

export async function submitPersonalTelegram2fa(
  token: string,
  password: string
): Promise<{ status: string; account_label?: string | null }> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/personal/telegram/2fa`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ password }),
  });
  return parseJson<{ status: string; account_label?: string | null }>(response);
}

export async function startPersonalTelegramPhone(
  token: string,
  payload: { phone: string; api_id?: number; api_hash?: string }
): Promise<{ status: string }> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/personal/telegram/phone/start`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  return parseJson<{ status: string }>(response);
}

export async function verifyPersonalTelegramPhone(
  token: string,
  payload: { code: string; password?: string }
): Promise<{ status: string; account_label?: string | null }> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/personal/telegram/phone/verify`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  return parseJson<{ status: string; account_label?: string | null }>(response);
}

export async function syncPersonalTelegramChats(
  token: string
): Promise<{ synced: number; chats: MonitoredChat[] }> {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/me/personal/telegram/sync-chats`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    },
    30000
  );
  return parseJson<{ synced: number; chats: MonitoredChat[] }>(response);
}

export async function disconnectPersonalTelegram(token: string): Promise<void> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/personal/telegram/disconnect`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  await parseJson(response);
}

export async function fetchPersonalWhatsAppStatus(
  token: string
): Promise<PersonalWhatsAppStatus> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/personal/whatsapp/status`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  return parseJson<PersonalWhatsAppStatus>(response);
}

export async function connectPersonalWhatsApp(
  token: string
): Promise<PersonalWhatsAppStatus> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/personal/whatsapp/connect`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseJson<PersonalWhatsAppStatus>(response);
}

export async function syncPersonalWhatsAppChats(
  token: string
): Promise<{ synced: number; chats: MonitoredChat[] }> {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/me/personal/whatsapp/sync-chats`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    },
    30000
  );
  return parseJson<{ synced: number; chats: MonitoredChat[] }>(response);
}

export async function disconnectPersonalWhatsApp(token: string): Promise<void> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/me/personal/whatsapp/disconnect`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  await parseJson(response);
}

export async function uploadDocument(
  token: string,
  file: File
): Promise<UploadDocumentResponse> {
  const form = new FormData();
  form.append("file", file);

  const response = await fetchWithTimeout(`${API_BASE_URL}/upload-doc/`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: form,
  });
  return parseJson<UploadDocumentResponse>(response);
}

export { API_BASE_URL };