from datetime import datetime, timedelta
import hmac
import secrets

from fastapi import APIRouter, Depends, HTTPException, Response, status
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel
from sqlmodel import Session, select

from app.core.deps import (
    OTP_EXPIRY_MINUTES,
    OTP_MAX_VERIFY_ATTEMPTS,
    clear_auth_cookie,
    enforce_otp_rate_limit,
    set_auth_cookie,
    to_user_public,
)
from app.core.email_service import send_otp_email
from app.core.redis_client import (
    delete_ephemeral_json,
    get_ephemeral_json,
    set_ephemeral_json,
)
from app.core.security import (
    create_access_token,
    get_password_hash,
    needs_password_rehash,
    verify_password,
)
from app.database import get_session
from app.models import (
    InboundMessage,
    Memory,
    PendingDraftReply,
    Task,
    User,
    UserChannelConfig,
    UserCreate,
    UserPublic,
    UserStyleSample,
    UserTelegramChat,
)

router = APIRouter(tags=["auth"])

DEMO_USERNAME = "demo_recruiter"
DEMO_EMAIL = "demo@twinlabs.local"


class SignupOtpRequest(BaseModel):
    username: str
    email: str
    password: str


class SignupOtpVerify(BaseModel):
    email: str
    otp: str


class LoginOtpRequest(BaseModel):
    username: str
    password: str


class LoginOtpVerify(BaseModel):
    username: str
    otp: str


def _seed_demo_account(session: Session) -> User:
    """Idempotently create a rich recruiter demo workspace with 7-day data."""
    now = datetime.utcnow()
    user = session.exec(select(User).where(User.username == DEMO_USERNAME)).first()
    if not user:
        user = User(
            username=DEMO_USERNAME,
            email=DEMO_EMAIL,
            hashed_password=get_password_hash(secrets.token_urlsafe(24)),
            is_active=True,
            display_name="Alex (Demo)",
            persona_bio="Product builder managing startup sprints, college ML labs, and vendor ops across Telegram & WhatsApp.",
            bot_paused=False,
            daily_digest_enabled=True,
            telegram_chat_id="999000111",
            whatsapp_phone="919876543210",
            vault_enabled=False,
        )
        session.add(user)
        session.commit()
        session.refresh(user)

    existing_tasks = session.exec(select(Task).where(Task.user_id == DEMO_USERNAME)).all()
    if existing_tasks:
        return user

    # Linked Telegram groups
    groups = [
        UserTelegramChat(user_id=DEMO_USERNAME, chat_id="-1001001", chat_title="Founder Sync", chat_type="supergroup", muted=False, created_at=now - timedelta(days=6)),
        UserTelegramChat(user_id=DEMO_USERNAME, chat_id="-1001002", chat_title="CS-401 ML Lab", chat_type="supergroup", muted=False, created_at=now - timedelta(days=5)),
        UserTelegramChat(user_id=DEMO_USERNAME, chat_id="-1001003", chat_title="Weekend Hangout", chat_type="group", muted=True, created_at=now - timedelta(days=4)),
    ]
    for g in groups:
        session.add(g)

    # Channel configs (Draft-and-Approve enabled)
    for ch in ("telegram", "whatsapp"):
        session.add(
            UserChannelConfig(
                user_id=DEMO_USERNAME,
                channel=ch,
                auto_reply_enabled=True,
                draft_mode_enabled=True,
                confidence_threshold=0.0,
            )
        )

    # Tasks spanning the last 7 days with realistic due dates & confidence
    demo_tasks = [
        Task(
            user_id=DEMO_USERNAME,
            title="Send updated seed deck to Riya",
            description="[From Aarav in Founder Sync] Include Q4 traction metrics and a 2-min Loom link.",
            status="pending",
            due_date=(now + timedelta(days=1)).strftime("%Y-%m-%d"),
            priority="high",
            confidence_score=0.96,
            source="telegram",
            created_at=now - timedelta(hours=3),
        ),
        Task(
            user_id=DEMO_USERNAME,
            title="Submit CS-401 ML ablation report",
            description="[From Prof. Sharma in CS-401 ML Lab] Include precision/recall tables before cutoff.",
            status="pending",
            due_date=(now + timedelta(days=2)).strftime("%Y-%m-%d"),
            priority="high",
            confidence_score=0.94,
            source="telegram",
            created_at=now - timedelta(days=1, hours=2),
        ),
        Task(
            user_id=DEMO_USERNAME,
            title="Confirm 50 boxes & share GST invoice",
            description="[From Priya] Forwarded WhatsApp voice note transcribed via Groq Whisper (0:14).",
            status="needs_review",
            due_date=(now + timedelta(days=3)).strftime("%Y-%m-%d"),
            priority="medium",
            confidence_score=0.62,
            source="whatsapp",
            created_at=now - timedelta(days=2, hours=4),
        ),
        Task(
            user_id=DEMO_USERNAME,
            title="Finalize Demo Day slide outline",
            description="[From Design Sync] Lock narrative beats before Monday morning standup.",
            status="done",
            due_date=(now - timedelta(days=1)).strftime("%Y-%m-%d"),
            priority="medium",
            confidence_score=0.91,
            source="telegram",
            created_at=now - timedelta(days=4, hours=1),
        ),
        Task(
            user_id=DEMO_USERNAME,
            title="Review cloud hosting budget sheet",
            description="[Manual] Compare Railway Postgres + Upstash Redis monthly limits.",
            status="done",
            due_date=(now - timedelta(days=2)).strftime("%Y-%m-%d"),
            priority="low",
            confidence_score=1.0,
            source="manual",
            created_at=now - timedelta(days=5, hours=5),
        ),
    ]
    for t in demo_tasks:
        session.add(t)

    # Memories spanning the last 7 days
    demo_memories = [
        Memory(user_id=DEMO_USERNAME, source="telegram", text="[PREFERENCE] [From Aarav in Founder Sync] Riya prefers 2-min Loom demos over live calls.", created_at=now - timedelta(hours=4)),
        Memory(user_id=DEMO_USERNAME, source="whatsapp", text="[PERSONAL_FACT] [From Priya] Priya orders 50 boxes for Tuesday morning delivery.", created_at=now - timedelta(days=1, hours=6)),
        Memory(user_id=DEMO_USERNAME, source="telegram", text="[COMMITMENT] [From Prof. Sharma in CS-401 ML Lab] Zero late submissions allowed for final ML report.", created_at=now - timedelta(days=2, hours=1)),
        Memory(user_id=DEMO_USERNAME, source="chat", text="assistant: You have two high-priority deadlines in the next 48 hours: Riya's seed deck and the CS-401 report.", created_at=now - timedelta(days=3, hours=3)),
        Memory(user_id=DEMO_USERNAME, source="chat", text="assistant: Priya's recurring Tuesday order is already logged in your memory vault.", created_at=now - timedelta(days=1, hours=1)),
        Memory(user_id=DEMO_USERNAME, source="telegram", text="[GOAL] [From Founder Sync] Ship v2 public beta with 1-click Local Vault sync this quarter.", created_at=now - timedelta(days=6, hours=2)),
    ]
    for m in demo_memories:
        session.add(m)

    # Inbound Telegram/WhatsApp signals across the week
    demo_messages = [
        InboundMessage(organization_id="default-org", user_id=DEMO_USERNAME, source="telegram", external_message_id="demo_1", raw_payload='{"text":"Send updated seed deck to Riya before Fri 3pm."}', normalized_payload="{}", status="processed", created_at=now - timedelta(hours=3)),
        InboundMessage(organization_id="default-org", user_id=DEMO_USERNAME, source="telegram", external_message_id="demo_2", raw_payload='{"text":"Prof moved ML report + ablation tables to Thu 11:59."}', normalized_payload="{}", status="processed", created_at=now - timedelta(days=1, hours=2)),
        InboundMessage(organization_id="default-org", user_id=DEMO_USERNAME, source="whatsapp", external_message_id="demo_3", raw_payload='{"text":"[Voice Note] Confirm 50 boxes for Tue AM and share revised GST invoice."}', normalized_payload="{}", status="processed", created_at=now - timedelta(days=2, hours=4)),
        InboundMessage(organization_id="default-org", user_id=DEMO_USERNAME, source="telegram", external_message_id="demo_4", raw_payload='{"text":"FYI Riya prefers 2-min Loom demos over live calls."}', normalized_payload="{}", status="processed", created_at=now - timedelta(days=3, hours=5)),
        InboundMessage(organization_id="default-org", user_id=DEMO_USERNAME, source="telegram", external_message_id="demo_5", raw_payload='{"text":"Let us lock Demo Day slides before Monday."}', normalized_payload="{}", status="processed", created_at=now - timedelta(days=4, hours=2)),
    ]
    for msg in demo_messages:
        session.add(msg)

    # Pending Draft-and-Approve replies
    demo_drafts = [
        PendingDraftReply(
            user_id=DEMO_USERNAME,
            channel="telegram",
            external_chat_id="-1001001",
            sender_name="Aarav",
            chat_title="Founder Sync",
            inbound_text="Did you send Riya the updated seed deck yet?",
            draft_reply="Wrapping up the traction slide now — sending Riya the deck + a 2-min Loom before 3pm Fri.",
            status="pending",
            created_at=now - timedelta(hours=2),
        ),
        PendingDraftReply(
            user_id=DEMO_USERNAME,
            channel="whatsapp",
            external_chat_id="919876543210",
            sender_name="Priya",
            chat_title="WhatsApp",
            inbound_text="[Voice Note] Hi Priya here, confirm 50 boxes for Tuesday morning delivery and send the revised GST invoice today.",
            draft_reply="Hi Priya! Confirmed 50 boxes for Tuesday morning — sharing the revised GST invoice within 15 mins.",
            status="pending",
            created_at=now - timedelta(hours=6),
        ),
    ]
    for d in demo_drafts:
        session.add(d)

    # Writing style samples for Style-RAG
    session.add(
        UserStyleSample(
            user_id=DEMO_USERNAME,
            channel="telegram",
            context_prompt="Can we push our call to 5pm?",
            user_reply="Works for me — sending the invite now.",
            created_at=now - timedelta(days=2),
        )
    )
    session.add(
        UserStyleSample(
            user_id=DEMO_USERNAME,
            channel="whatsapp",
            context_prompt="Share the latest invoice when free.",
            user_reply="On it — sending the PDF in 10 mins.",
            created_at=now - timedelta(days=1),
        )
    )

    session.commit()
    return user


@router.post("/users/", response_model=UserPublic)
def create_user(
    user_input: UserCreate,
    session: Session = Depends(get_session),
):
    existing_user = session.exec(
        select(User).where(User.username == user_input.username)
    ).first()
    if existing_user:
        raise HTTPException(status_code=400, detail="Username already taken")

    user_db = User(
        username=user_input.username,
        email=user_input.email,
        hashed_password=get_password_hash(user_input.password),
        is_active=user_input.is_active,
    )
    session.add(user_db)
    session.commit()
    session.refresh(user_db)
    return to_user_public(user_db)


@router.post("/token")
def login_for_access_token(
    response: Response,
    form_data: OAuth2PasswordRequestForm = Depends(),
    session: Session = Depends(get_session),
):
    user = session.exec(
        select(User).where(User.username == form_data.username)
    ).first()
    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if needs_password_rehash(user.hashed_password):
        user.hashed_password = get_password_hash(form_data.password)
        session.add(user)
        session.commit()
    role = getattr(user, "role", "user") or "user"
    access_token = create_access_token(data={"sub": user.username, "role": role})
    set_auth_cookie(response, access_token, max_age_seconds=1800)
    return {"access_token": access_token, "token_type": "bearer", "role": role}


@router.post("/auth/logout")
def logout_session(response: Response):
    clear_auth_cookie(response)
    return {"status": "logged_out"}


@router.post("/auth/demo")
def login_demo_account(response: Response, session: Session = Depends(get_session)):
    """1-Click recruiter/guest demo account with realistic pre-seeded multi-channel data."""
    user = _seed_demo_account(session)
    role = getattr(user, "role", "user") or "user"
    access_token = create_access_token(
        data={"sub": user.username, "role": role},
        expires_delta=timedelta(hours=2),
    )
    set_auth_cookie(response, access_token, max_age_seconds=7200)
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "username": user.username,
        "role": role,
    }


@router.post("/auth/request-signup-otp")
def request_signup_otp(
    payload: SignupOtpRequest,
    session: Session = Depends(get_session),
):
    enforce_otp_rate_limit(f"signup:{payload.email.lower()}")
    existing_user = session.exec(
        select(User).where(
            (User.username == payload.username) | (User.email == payload.email)
        )
    ).first()
    if existing_user:
        raise HTTPException(status_code=400, detail="Username or email already registered")

    otp = f"{secrets.randbelow(1_000_000):06d}"
    set_ephemeral_json(
        "signup_otp",
        payload.email.lower(),
        {
            "username": payload.username,
            "email": payload.email,
            "hashed_password": get_password_hash(payload.password),
            "otp": otp,
            "attempts": 0,
        },
        ttl_seconds=OTP_EXPIRY_MINUTES * 60,
    )
    sent, error_message = send_otp_email(payload.email, otp)
    if not sent:
        delete_ephemeral_json("signup_otp", payload.email.lower())
        raise HTTPException(
            status_code=500,
            detail=f"Failed to send OTP email: {error_message}",
        )
    return {"status": "otp_sent", "email": payload.email}


@router.post("/auth/verify-signup-otp", response_model=UserPublic)
def verify_signup_otp(
    payload: SignupOtpVerify,
    session: Session = Depends(get_session),
):
    email_key = payload.email.lower()
    pending = get_ephemeral_json("signup_otp", email_key)
    if not pending:
        raise HTTPException(status_code=400, detail="No pending signup found or OTP expired")

    if int(pending.get("attempts", 0)) >= OTP_MAX_VERIFY_ATTEMPTS:
        delete_ephemeral_json("signup_otp", email_key)
        raise HTTPException(status_code=429, detail="Too many invalid OTP attempts")
    if not hmac.compare_digest(str(pending["otp"]), payload.otp):
        pending["attempts"] = int(pending.get("attempts", 0)) + 1
        set_ephemeral_json(
            "signup_otp",
            email_key,
            pending,
            ttl_seconds=OTP_EXPIRY_MINUTES * 60,
        )
        raise HTTPException(status_code=400, detail="Invalid OTP")

    user_db = User(
        username=str(pending["username"]),
        email=str(pending["email"]),
        hashed_password=str(pending["hashed_password"]),
        is_active=True,
    )
    session.add(user_db)
    session.commit()
    session.refresh(user_db)
    delete_ephemeral_json("signup_otp", email_key)
    return to_user_public(user_db)


@router.post("/auth/request-login-otp")
def request_login_otp(
    payload: LoginOtpRequest,
    session: Session = Depends(get_session),
):
    enforce_otp_rate_limit(f"login:{payload.username.lower()}")
    user = session.exec(select(User).where(User.username == payload.username)).first()
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
        )
    if needs_password_rehash(user.hashed_password):
        user.hashed_password = get_password_hash(payload.password)
        session.add(user)
        session.commit()
    otp = f"{secrets.randbelow(1_000_000):06d}"
    set_ephemeral_json(
        "login_otp",
        payload.username,
        {"otp": otp, "attempts": 0},
        ttl_seconds=OTP_EXPIRY_MINUTES * 60,
    )
    sent, error_message = send_otp_email(user.email, otp)
    if not sent:
        delete_ephemeral_json("login_otp", payload.username)
        raise HTTPException(
            status_code=500,
            detail=f"Failed to send OTP email: {error_message}",
        )
    return {"status": "otp_sent", "username": payload.username}


@router.post("/auth/verify-login-otp")
def verify_login_otp(
    payload: LoginOtpVerify,
    response: Response,
    session: Session = Depends(get_session),
):
    pending = get_ephemeral_json("login_otp", payload.username)
    if not pending:
        raise HTTPException(status_code=400, detail="No pending login found or OTP expired")
    if int(pending.get("attempts", 0)) >= OTP_MAX_VERIFY_ATTEMPTS:
        delete_ephemeral_json("login_otp", payload.username)
        raise HTTPException(status_code=429, detail="Too many invalid OTP attempts")
    if not hmac.compare_digest(str(pending["otp"]), payload.otp):
        pending["attempts"] = int(pending.get("attempts", 0)) + 1
        set_ephemeral_json(
            "login_otp",
            payload.username,
            pending,
            ttl_seconds=OTP_EXPIRY_MINUTES * 60,
        )
        raise HTTPException(status_code=400, detail="Invalid OTP")
    delete_ephemeral_json("login_otp", payload.username)
    user = session.exec(select(User).where(User.username == payload.username)).first()
    role = (getattr(user, "role", "user") if user else "user") or "user"
    access_token = create_access_token(data={"sub": payload.username, "role": role})
    set_auth_cookie(response, access_token, max_age_seconds=1800)
    return {"access_token": access_token, "token_type": "bearer", "role": role}
