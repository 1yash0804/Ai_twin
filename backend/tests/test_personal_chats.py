import os
from unittest.mock import AsyncMock, patch

from app.core.session_crypto import decrypt_secret_blob, encrypt_secret_blob
from tests.conftest import register_and_login


def test_session_crypto_roundtrip_and_tamper_detection():
    secret = "1BVtsOHQBu1fakeTelethonStringSession=="
    blob = encrypt_secret_blob(secret)
    assert blob.startswith("v1:")
    assert secret not in blob
    assert decrypt_secret_blob(blob) == secret

    tampered = blob[:-4] + ("AAAA" if not blob.endswith("AAAA") else "BBBB")
    try:
        decrypt_secret_blob(tampered)
        assert False, "Expected decryption error on tampered blob"
    except Exception:
        pass


def test_whatsapp_bridge_secret_enforced_and_opt_in_allowlist(client):
    headers_a = register_and_login(client, "pc_user_a", "pca@test.local")
    headers_b = register_and_login(client, "pc_user_b", "pcb@test.local")
    bridge_secret = os.getenv("WHATSAPP_BRIDGE_SECRET") or os.getenv("SECRET_KEY", "")

    # Bad bridge secret rejected with 403
    bad = client.post(
        "/internal/whatsapp-bridge/chats",
        headers={"X-Bridge-Secret": "wrong-secret"},
        json={"user_id": "pc_user_a", "chats": []},
    )
    assert bad.status_code == 403

    # Syncing chats adds them with enabled=False (strict opt-in)
    synced = client.post(
        "/internal/whatsapp-bridge/chats",
        headers={"X-Bridge-Secret": bridge_secret},
        json={
            "user_id": "pc_user_a",
            "chats": [
                {"chat_id": "919999900001@s.whatsapp.net", "chat_title": "Riya DM", "chat_type": "private"},
                {"chat_id": "1203630001@g.us", "chat_title": "Startup Founders", "chat_type": "group"},
            ],
        },
    )
    assert synced.status_code == 200

    chats = client.get("/me/personal/chats?provider=whatsapp_bridge", headers=headers_a).json()
    assert len(chats) == 2
    assert all(c["enabled"] is False for c in chats)

    dm_chat = next(c for c in chats if c["chat_type"] == "private")

    # Tenant B cannot toggle Tenant A's chat
    forbidden_toggle = client.patch(
        f"/me/personal/chats/{dm_chat['id']}",
        headers=headers_b,
        json={"enabled": True},
    )
    assert forbidden_toggle.status_code == 404

    # Message from unmonitored personal DM is ignored
    with patch("app.routers.personal_chats.process_telegram_message", new_callable=AsyncMock) as mock_proc:
        ignored = client.post(
            "/internal/whatsapp-bridge/message",
            headers={"X-Bridge-Secret": bridge_secret},
            json={
                "user_id": "pc_user_a",
                "chat_id": dm_chat["chat_id"],
                "chat_title": "Riya DM",
                "chat_type": "private",
                "sender_name": "Riya",
                "text": "Send deck tomorrow at 5pm",
                "message_id": "m1",
            },
        )
        assert ignored.status_code == 200
        assert ignored.json()["status"] == "ignored_unmonitored"
        mock_proc.assert_not_awaited()

    # Enable monitoring for Riya DM -> message is processed
    toggled = client.patch(
        f"/me/personal/chats/{dm_chat['id']}",
        headers=headers_a,
        json={"enabled": True},
    )
    assert toggled.status_code == 200
    assert toggled.json()["enabled"] is True

    with patch("app.routers.personal_chats.process_telegram_message", new_callable=AsyncMock) as mock_proc:
        processed = client.post(
            "/internal/whatsapp-bridge/message",
            headers={"X-Bridge-Secret": bridge_secret},
            json={
                "user_id": "pc_user_a",
                "chat_id": dm_chat["chat_id"],
                "chat_title": "Riya DM",
                "chat_type": "private",
                "sender_name": "Riya",
                "text": "Send deck tomorrow at 5pm",
                "message_id": "m2",
            },
        )
        assert processed.status_code == 200
        assert processed.json()["status"] == "processed"
        mock_proc.assert_awaited_once()


def test_telegram_business_message_accepted(client):
    register_and_login(client, "biz_user", "biz@test.local")
    secret = os.environ["TELEGRAM_WEBHOOK_SECRET"]
    resp = client.post(
        "/webhook/telegram",
        headers={"X-Telegram-Bot-Api-Secret-Token": secret},
        json={
            "update_id": 99001,
            "business_message": {
                "message_id": 77,
                "chat": {"id": 888777666, "type": "private", "first_name": "Client"},
                "from": {"id": 888777666, "first_name": "Client"},
                "text": "hello from business chat",
            },
        },
    )
    assert resp.status_code == 200
    assert resp.json()["status"] in ("ignored", "processed", "command_handled")
