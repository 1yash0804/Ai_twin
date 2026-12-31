import logging
import os

from fastapi import Depends, HTTPException, Request, Response, status
from fastapi.security import OAuth2PasswordBearer
import httpx
from jose import JWTError, jwt
from sqlmodel import Session, select

from app.core.redis_client import (
    check_rate_limit,
    get_ephemeral_json,
    set_ephemeral_json,
)
from app.core.security import ALGORITHM, SECRET_KEY
from app.database import get_session
from app.models import User, UserPublic

logger = logging.getLogger("ai_twin.deps")

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="token", auto_error=False)

AUTH_COOKIE_NAME = "twinlabs_access_token"
OTP_EXPIRY_MINUTES = 10
OTP_MAX_VERIFY_ATTEMPTS = 5
OTP_RATE_LIMIT_WINDOW_SECONDS = 300
OTP_RATE_LIMIT_MAX_REQUESTS = 5
MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024  # 10MB
ALLOWED_UPLOAD_EXTENSIONS = {".pdf", ".txt"}
ALLOWED_UPLOAD_CONTENT_TYPES = {"application/pdf", "text/plain"}

OUTBOUND_HTTP_TIMEOUT = httpx.Timeout(15.0, connect=5.0)


def set_auth_cookie(response: Response, token: str, max_age_seconds: int = 1800) -> None:
    """Attach an HttpOnly, SameSite=Lax JWT cookie (Secure in production)."""
    is_prod = os.getenv("ENVIRONMENT", "development").lower() == "production"
    response.set_cookie(
        key=AUTH_COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        secure=is_prod,
        max_age=max_age_seconds,
        path="/",
    )


def clear_auth_cookie(response: Response) -> None:
    response.delete_cookie(key=AUTH_COOKIE_NAME, path="/")


def enforce_otp_rate_limit(identifier: str) -> None:
    allowed = check_rate_limit(
        identifier=identifier,
        window_seconds=OTP_RATE_LIMIT_WINDOW_SECONDS,
        max_requests=OTP_RATE_LIMIT_MAX_REQUESTS,
    )
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail="Too many OTP requests. Please try again later",
        )


def get_idempotent_response(user_id: str, scope: str, key: str | None) -> dict | None:
    if not key:
        return None
    cleaned = key.strip()[:128]
    if not cleaned:
        return None
    return get_ephemeral_json(f"idem:{scope}", f"{user_id}:{cleaned}")


def save_idempotent_response(
    user_id: str,
    scope: str,
    key: str | None,
    payload: dict,
    ttl_seconds: int = 86400,
) -> None:
    if not key:
        return
    cleaned = key.strip()[:128]
    if not cleaned:
        return
    set_ephemeral_json(f"idem:{scope}", f"{user_id}:{cleaned}", payload, ttl_seconds=ttl_seconds)


def to_user_public(user: User) -> UserPublic:
    return UserPublic(
        id=user.id,
        username=user.username,
        email=user.email,
        is_active=user.is_active,
        display_name=user.display_name,
        persona_bio=user.persona_bio,
        bot_paused=user.bot_paused,
        daily_digest_enabled=user.daily_digest_enabled,
        vault_enabled=user.vault_enabled,
        telegram_connected=bool(user.telegram_chat_id),
        whatsapp_phone=user.whatsapp_phone,
        role=getattr(user, "role", "user") or "user",
    )


async def send_telegram_message(chat_id: int, text: str) -> bool:
    bot_token = os.getenv("TELEGRAM_BOT_TOKEN")
    if not bot_token:
        logger.warning("Telegram token missing; cannot send message")
        return False

    url = f"https://api.telegram.org/bot{bot_token}/sendMessage"
    payload = {"chat_id": chat_id, "text": text}
    try:
        async with httpx.AsyncClient(timeout=OUTBOUND_HTTP_TIMEOUT) as client:
            response = await client.post(url, json=payload)
        return response.is_success and response.json().get("ok") is True
    except (httpx.HTTPError, ValueError):
        logger.warning("Telegram delivery could not be confirmed")
        return False


async def get_current_user(
    request: Request,
    token: str | None = Depends(oauth2_scheme),
    session: Session = Depends(get_session),
) -> User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )

    resolved_token = token or request.cookies.get(AUTH_COOKIE_NAME)
    if not resolved_token:
        raise credentials_exception

    try:
        payload = jwt.decode(resolved_token, SECRET_KEY, algorithms=[ALGORITHM])
        username: str | None = payload.get("sub")
        if username is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception

    user = session.exec(select(User).where(User.username == username)).first()
    if user is None:
        raise credentials_exception

    return user


def require_role(*allowed_roles: str):
    """RBAC dependency factory enforcing that the authenticated user holds an allowed role."""

    async def _role_checker(current_user: User = Depends(get_current_user)) -> User:
        user_role = getattr(current_user, "role", "user") or "user"
        if user_role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions for this resource",
            )
        return current_user

    return _role_checker
