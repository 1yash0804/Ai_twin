from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlmodel import Session, delete as sql_delete, select

from app.core.deps import get_current_user
from app.core.vault_crypto import validate_public_key_pem
from app.database import get_session
from app.models import EncryptedRelayItem, Memory, Task, User, UserPrivacyLog

router = APIRouter(tags=["vault"])


class VaultPublicKeyPayload(BaseModel):
    public_key_pem: str
    wipe_server_plaintext: bool = False


class VaultAckPayload(BaseModel):
    item_ids: list[int]


@router.get("/me/vault/status")
def get_vault_status(
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    pending_count = len(
        session.exec(
            select(EncryptedRelayItem).where(
                EncryptedRelayItem.user_id == current_user.username
            )
        ).all()
    )
    return {
        "vault_enabled": current_user.vault_enabled,
        "has_public_key": bool(current_user.vault_public_key_pem),
        "pending_count": pending_count,
    }


@router.post("/me/vault/public-key")
def register_vault_public_key(
    payload: VaultPublicKeyPayload,
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    if not validate_public_key_pem(payload.public_key_pem):
        raise HTTPException(
            status_code=400,
            detail="Invalid RSA public key PEM (minimum 2048-bit RSA required)",
        )
    current_user.vault_public_key_pem = payload.public_key_pem
    current_user.vault_enabled = True
    session.add(current_user)
    session.add(UserPrivacyLog(user_id=current_user.username, action="vault_enabled"))

    if payload.wipe_server_plaintext:
        session.exec(sql_delete(Task).where(Task.user_id == current_user.username))
        session.exec(sql_delete(Memory).where(Memory.user_id == current_user.username))

    session.commit()
    return {"status": "vault_enabled", "vault_enabled": True}


@router.post("/me/vault/disable")
def disable_vault(
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    current_user.vault_enabled = False
    session.add(current_user)
    session.commit()
    return {"status": "vault_disabled", "vault_enabled": False}


@router.get("/me/vault/pending")
def get_pending_vault_items(
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    return session.exec(
        select(EncryptedRelayItem)
        .where(EncryptedRelayItem.user_id == current_user.username)
        .order_by(EncryptedRelayItem.created_at.asc())
    ).all()


@router.post("/me/vault/ack")
def ack_vault_items(
    payload: VaultAckPayload,
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    deleted = 0
    for item_id in payload.item_ids:
        item = session.exec(
            select(EncryptedRelayItem).where(
                EncryptedRelayItem.id == item_id,
                EncryptedRelayItem.user_id == current_user.username,
            )
        ).first()
        if item:
            session.delete(item)
            deleted += 1
    session.commit()
    return {"status": "acked", "deleted": deleted}
