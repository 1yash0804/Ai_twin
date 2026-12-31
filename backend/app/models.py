from typing import Optional
from sqlmodel import Field, SQLModel
from datetime import datetime
# 1. The Base Model (Shared fields)
class UserBase(SQLModel):
    username: str = Field(index=True)
    email: str
    is_active: bool = True

# 2. The Database Table (What sits in the hard drive)
# It inherits username/email from UserBase, but adds the 'secret' hash.
class User(UserBase, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    hashed_password: str
    display_name: Optional[str] = None
    persona_bio: Optional[str] = None
    bot_paused: bool = Field(default=False)
    daily_digest_enabled: bool = Field(default=True)
    privacy_consent_at: Optional[datetime] = None
    telegram_chat_id: Optional[str] = None
    telegram_connect_token: Optional[str] = None
    telegram_connect_token_at: Optional[datetime] = None
    whatsapp_phone: Optional[str] = Field(default=None, index=True)
    vault_public_key_pem: Optional[str] = None
    vault_enabled: bool = Field(default=False)
    role: str = Field(default="user", index=True)

# 3. The Input Schema (What the user sends in JSON)
# It inherits username/email, but adds the 'plain' password.
class UserCreate(UserBase):
    password: str


class UserPublic(UserBase):
    id: Optional[int] = None
    display_name: Optional[str] = None
    persona_bio: Optional[str] = None
    bot_paused: bool = False
    daily_digest_enabled: bool = True
    vault_enabled: bool = False
    telegram_connected: bool = False
    whatsapp_phone: Optional[str] = None
    role: str = "user"

# ... (keep your existing imports and User class)

class Memory(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    user_id: str = Field(index=True)
    text: str
    source: str = Field(default="chat", index=True)
    created_at: datetime = Field(default_factory=datetime.utcnow, index=True)

class MemoryCreate(SQLModel):
    text: str

class DocumentLog(SQLModel, table=True):
    __tablename__ = "documents"
    
    id: int | None = Field(default=None, primary_key=True)
    filename: str
    upload_timestamp: datetime = Field(default_factory=datetime.utcnow)
    user_id: int = Field(foreign_key="user.id")


# --- Extracted Tasks (from extractor.py) ---
class Task(SQLModel, table=True):
    __tablename__ = "tasks"

    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: str = Field(index=True)
    title: Optional[str] = None
    description: str
    status: str = "pending"
    due_date: Optional[str] = None
    priority: str = "medium"
    confidence_score: float = 0.0
    source: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow, index=True)


# --- Per-user LoRA adapter metadata ---
class UserLoraAdapter(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: str = Field(index=True)
    adapter_name: Optional[str] = None
    status: str = "none"  # none | scheduled | training | ready | error
    last_trained_at: Optional[datetime] = None
    examples_used: int = 0
    notes: Optional[str] = None


# --- Per-channel auto-reply configuration ---
class UserChannelConfig(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: str = Field(index=True)
    channel: str
    auto_reply_enabled: bool = True
    draft_mode_enabled: bool = Field(default=True)
    confidence_threshold: float = 0.0
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)


# --- Multi-channel ingestion pipeline tables ---
class InboundMessage(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    organization_id: str = Field(index=True)
    user_id: str = Field(index=True)
    source: str
    external_message_id: str = Field(index=True)
    raw_payload: str
    normalized_payload: str
    status: str = "received"
    created_at: datetime = Field(default_factory=datetime.utcnow, index=True)
    purged_at: Optional[datetime] = None
    raw_payload_purged: bool = Field(default=False)

class Commitment(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    organization_id: str = Field(index=True)
    user_id: str = Field(index=True)
    message_id: str = Field(index=True)
    commitment_detected: bool
    confidence_score: float
    subject: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)


class DeadlineInference(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    organization_id: str = Field(index=True)
    user_id: str = Field(index=True)
    message_id: str = Field(index=True)
    inferred_deadline: Optional[str] = None
    confidence_score: Optional[float] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)


class ExtractedTaskRecord(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    organization_id: str = Field(index=True)
    user_id: str = Field(index=True)
    message_id: str = Field(index=True)
    description: str
    confidence_score: float
    created_at: datetime = Field(default_factory=datetime.utcnow)


class PipelineRun(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    organization_id: str = Field(index=True)
    user_id: str = Field(index=True)
    message_id: str = Field(index=True)
    status: str = "completed"
    stage_notes: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)

class UserPrivacyLog(SQLModel, table=True):
    __tablename__ = "privacy_logs"

    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: str = Field(index=True)
    action: str  # "consent", "delete_all", "pause", "resume", "export", "vault_enabled"
    ip_address: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)


class UserTelegramChat(SQLModel, table=True):
    """Maps Telegram chats/groups to TwinLabs users so messages from anyone in a linked group are captured."""
    __tablename__ = "user_telegram_chats"

    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: str = Field(index=True)
    chat_id: str = Field(index=True)
    chat_title: Optional[str] = None
    chat_type: str = Field(default="private")
    muted: bool = Field(default=False)
    created_at: datetime = Field(default_factory=datetime.utcnow)


class EncryptedRelayItem(SQLModel, table=True):
    """
    Ephemeral encrypted inbox for Hybrid Local-First Vault.
    Sealed with the user's RSA-OAEP public key; deleted immediately once the client syncs & acks.
    """
    __tablename__ = "encrypted_relay_items"

    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: str = Field(index=True)
    item_type: str = Field(index=True)  # "task" | "memory"
    source: str = Field(default="telegram")
    encrypted_key: str
    iv: str
    ciphertext: str
    alg: str = Field(default="RSA-OAEP-256+AES-256-GCM")
    created_at: datetime = Field(default_factory=datetime.utcnow)


class UserStyleSample(SQLModel, table=True):
    """User-approved writing examples used for Style-RAG few-shot prompting and LoRA dataset export."""
    __tablename__ = "user_style_samples"

    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: str = Field(index=True)
    channel: str = Field(default="telegram")
    context_prompt: str
    user_reply: str
    created_at: datetime = Field(default_factory=datetime.utcnow)


class PendingDraftReply(SQLModel, table=True):
    """Draft-and-Approve reply queue so the AI Twin asks before sending on the user's behalf."""
    __tablename__ = "pending_draft_replies"

    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: str = Field(index=True)
    channel: str = Field(default="telegram")  # "telegram" | "whatsapp"
    external_chat_id: str
    sender_name: str = Field(default="Contact")
    chat_title: Optional[str] = None
    inbound_text: str
    draft_reply: str
    status: str = Field(default="pending", index=True)  # pending | sent | rejected
    created_at: datetime = Field(default_factory=datetime.utcnow)
    resolved_at: Optional[datetime] = None


class UserPersonalConnector(SQLModel, table=True):
    """Stores encrypted personal-chat connector session metadata (Telethon / WhatsApp Linked Device)."""
    __tablename__ = "user_personal_connectors"

    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: str = Field(index=True)
    provider: str = Field(index=True)  # "telegram_mtproto" | "whatsapp_bridge"
    status: str = Field(default="disconnected")  # disconnected | qr_pending | 2fa_required | connected | error
    account_label: Optional[str] = None
    encrypted_session: Optional[str] = None
    updated_at: datetime = Field(default_factory=datetime.utcnow)


class UserMonitoredChat(SQLModel, table=True):
    """Strict opt-in allowlist of personal 1-on-1 DMs and groups monitored for extraction."""
    __tablename__ = "user_monitored_chats"

    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: str = Field(index=True)
    provider: str = Field(index=True)  # "telegram_mtproto" | "whatsapp_bridge"
    chat_id: str = Field(index=True)
    chat_title: Optional[str] = None
    chat_type: str = Field(default="private")  # "private" | "group" | "channel"
    enabled: bool = Field(default=False)
    last_message_at: Optional[datetime] = None
    updated_at: datetime = Field(default_factory=datetime.utcnow)
