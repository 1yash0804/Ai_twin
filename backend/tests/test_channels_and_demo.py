import hashlib
import hmac

from app.ingestion.whatsapp_gateway import verify_whatsapp_signature
from app.routers import channels
from tests.conftest import register_and_login


def test_telegram_webhook_secret_pairing_and_group_autosync(client, monkeypatch):
    sent_messages: list[tuple[int, str]] = []

    async def fake_send(chat_id: int, text: str):
        sent_messages.append((chat_id, text))

    monkeypatch.setattr(channels, "send_telegram_message", fake_send)

    # Wrong secret must be rejected
    bad = client.post(
        "/webhook/telegram",
        headers={"X-Telegram-Bot-Api-Secret-Token": "wrong"},
        json={},
    )
    assert bad.status_code == 401

    headers = register_and_login(client, "tg_user", "tg@test.local")
    link_resp = client.get("/me/telegram/connect-link", headers=headers)
    assert link_resp.status_code == 200
    data = link_resp.json()
    assert "start=" in data["link"]
    assert "startgroup=true" in data["group_picker_link"]
    token = data["link"].split("start=")[1]

    # /start <token> pairs telegram_chat_id
    pair_resp = client.post(
        "/webhook/telegram",
        headers={"X-Telegram-Bot-Api-Secret-Token": "test-tg-webhook-secret"},
        json={
            "message": {
                "message_id": 1,
                "chat": {"id": 555666, "type": "private"},
                "from": {"id": 555666, "first_name": "Yash"},
                "text": f"/start {token}",
            }
        },
    )
    assert pair_resp.status_code == 200
    assert pair_resp.json()["status"] == "command_handled"
    assert client.get("/me/profile", headers=headers).json()["telegram_connected"] is True

    # my_chat_member auto-links the group
    join_resp = client.post(
        "/webhook/telegram",
        headers={"X-Telegram-Bot-Api-Secret-Token": "test-tg-webhook-secret"},
        json={
            "my_chat_member": {
                "chat": {"id": -100777888, "title": "Core Builders", "type": "supergroup"},
                "from": {"id": 555666, "first_name": "Yash"},
                "new_chat_member": {"status": "member"},
            }
        },
    )
    assert join_resp.status_code == 200
    assert join_resp.json()["status"] == "group_linked"

    chats = client.get("/me/telegram/chats", headers=headers).json()
    assert len(chats) == 1
    assert chats[0]["chat_title"] == "Core Builders"
    assert chats[0]["muted"] is False

    # Leaving mutes the group
    leave_resp = client.post(
        "/webhook/telegram",
        headers={"X-Telegram-Bot-Api-Secret-Token": "test-tg-webhook-secret"},
        json={
            "my_chat_member": {
                "chat": {"id": -100777888, "title": "Core Builders", "type": "supergroup"},
                "from": {"id": 555666, "first_name": "Yash"},
                "new_chat_member": {"status": "left"},
            }
        },
    )
    assert leave_resp.status_code == 200
    assert leave_resp.json()["status"] == "group_muted"
    chats_after = client.get("/me/telegram/chats", headers=headers).json()
    assert chats_after[0]["muted"] is True


def test_whatsapp_webhook_and_hmac_fail_closed_in_prod(monkeypatch):
    body = b'{"entry":[]}'

    # Fail closed in production when secret is missing
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.delenv("WHATSAPP_APP_SECRET", raising=False)
    assert verify_whatsapp_signature(body, None) is False

    # Validate HMAC signature strictly when configured
    secret = "meta-secret-xyz"
    monkeypatch.setenv("WHATSAPP_APP_SECRET", secret)
    valid_sig = "sha256=" + hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    assert verify_whatsapp_signature(body, valid_sig) is True
    assert verify_whatsapp_signature(body, "sha256=deadbeef") is False


def test_demo_endpoint_idempotency_and_daily_series(client):
    r1 = client.post("/auth/demo")
    r2 = client.post("/auth/demo")
    assert r1.status_code == 200
    assert r2.status_code == 200
    token = r1.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    stats = client.get("/me/stats", headers=headers)
    assert stats.status_code == 200
    payload = stats.json()
    assert payload["tasks_extracted"] == 5
    assert payload["memories_created"] == 6
    series = payload["daily_series"]
    assert len(series["labels"]) == 7
    assert len(series["tasks"]) == 7
    assert len(series["memories"]) == 7
    assert len(series["messages"]) == 7
    assert len(series["signals"]) == 7
