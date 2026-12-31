"""Exercise every documented API operation against the temporary SQLite test DB."""
import re
from unittest.mock import AsyncMock, Mock

import httpx
from sqlmodel import Session, select

from app.database import engine
from app.models import User
from app.routers import auth, chat, personal_chats, personalization, workspace
from app.services import personalization as style
from main import app
from tests.test_security_and_vault import _generate_rsa_pair


def test_openapi_journeys(client, monkeypatch, tmp_path):
    seen = set()
    headers = {}
    monkeypatch.chdir(tmp_path)
    monkeypatch.delenv("LORA_TRAINER_WEBHOOK_URL", raising=False)
    monkeypatch.setenv("WHATSAPP_BRIDGE_SECRET", "local-bridge")
    monkeypatch.setenv("WHATSAPP_VERIFY_TOKEN", "test-verify")
    monkeypatch.setenv("ENVIRONMENT", "development")
    monkeypatch.delenv("WHATSAPP_APP_SECRET", raising=False)
    client.cookies.clear()

    def call(method, route, *, key=None, **kwargs):
        path = route.replace("{id}", str(key))
        kwargs.setdefault("headers", headers)
        response = client.request(method, path, **kwargs)
        assert response.is_success, (method, path, response.status_code, response.text[:180])
        template = next(p for p in schema if method.lower() in schema[p] and re.fullmatch(re.sub(r"{[^}]+}", "[^/]+", p), path))
        seen.add((method.lower(), template))
        if "application/json" in response.headers.get("content-type", ""):
            return response.json()
        return response.text

    schema = app.openapi()["paths"]
    def get(path, **opts):
        return call("GET", path, **opts)

    def post(path, body=None, **opts):
        return call("POST", path, json=body, **opts)

    assert get("/")["status"] == "active"
    assert get("/health")["status"] == "active"
    get("/setup/requirements")
    credentials = dict(username="journey_test", password="Test-session-321!")
    post("/users/", dict(**credentials, email="journey@example.org"))
    access = post("/token", data=credentials)
    headers["Authorization"] = "Bearer " + access["access_token"]
    get("/metrics")
    with Session(engine) as db:
        user = db.exec(select(User).where(User.username == credentials["username"])).one()
        user.role = "admin"
        db.add(user)
        db.commit()
    assert get("/admin/metrics")["requested_by"] == credentials["username"]
    post("/auth/logout")
    headers.clear()
    assert client.get("/me/profile").status_code == 401

    mail = Mock(return_value=(True, None))
    monkeypatch.setattr(auth, "send_otp_email", mail)
    account = dict(username="journey_otp", password="Test-session-321!")
    email = "journey-otp@example.org"
    post("/auth/request-signup-otp", dict(**account, email=email))
    post("/auth/verify-signup-otp", dict(email=email, otp=mail.call_args.args[1]))
    post("/auth/request-login-otp", account)
    assert post("/auth/verify-login-otp", dict(username=account["username"], otp=mail.call_args.args[1]))["access_token"]

    demo = post("/auth/demo")
    headers["Authorization"] = "Bearer " + demo["access_token"]
    assert get("/me/profile")["username"] == demo["username"]
    call("PATCH", "/me/profile", json={"display_name": "Demo"})
    assert get("/me/profile")["display_name"] == "Demo"
    get("/me/stats")
    get("/me/activities")
    task = post("/me/tasks", dict(title="Check inbox", description="Test"))
    assert any(t["id"] == task["id"] for t in get("/me/tasks"))
    assert call("PATCH", "/me/tasks/{id}", key=task["id"], json={"status":"done"})["status"] == "done"
    call("DELETE", "/me/tasks/{id}", key=task["id"])
    call("DELETE", "/me/memories/{id}", key=get("/me/memories")[0]["id"])
    monkeypatch.setattr(workspace.process_document_task, "delay", Mock(return_value=Mock(id="test-job")))
    assert post("/upload-doc/", files={"file": ("notes.txt", b"test", "text/plain")})["task_id"] == "test-job"

    _, pem = _generate_rsa_pair()
    post("/me/vault/public-key", {"public_key_pem": pem, "wipe_server_plaintext": False})
    get("/me/vault/status")
    get("/me/vault/pending")
    post("/me/vault/ack", {"item_ids":[]})
    async def stream(**kwargs):
        yield "sample"
    monkeypatch.setattr(chat, "generate_answer", lambda **kw: "sample")
    monkeypatch.setattr(chat, "stream_answer", stream)
    monkeypatch.setattr(chat.intent_classifier, "classify", lambda q: "general")
    assert post("/chat/", {"query":"test"})["response"] == "sample"
    assert '"done": true' in post("/chat/stream", {"query":"test"})
    post("/me/vault/disable")

    get("/me/lora")
    monkeypatch.setattr(style, "__file__", str(tmp_path / "a/b/c/module.py"))
    post("/me/lora/schedule")
    get("/me/lora/dataset")
    sample = post("/me/style-samples", dict(context_prompt="Test", user_reply="Thanks!"))
    get("/me/style-samples")
    call("DELETE", "/me/style-samples/{id}", key=sample["id"])
    drafts = get("/me/drafts")
    failed = AsyncMock(return_value=False)
    monkeypatch.setattr(personalization, "send_telegram_message", failed)
    monkeypatch.setattr(personalization, "send_whatsapp_message", failed)
    for draft in drafts[:2]:
        url = f"/me/drafts/{draft['id']}/approve"
        assert client.post(url, headers=headers, json={}).status_code == 502
    assert all(row["status"] == "pending" for row in get("/me/drafts")[:2])
    monkeypatch.setattr(personalization, "send_telegram_message", AsyncMock(return_value=True))
    monkeypatch.setattr(personalization, "send_whatsapp_message", AsyncMock(return_value=True))
    post("/me/drafts/{id}/approve", {}, key=drafts[0]["id"])
    post("/me/drafts/{id}/reject", key=drafts[1]["id"])
    for draft in drafts[:2]:
        assert client.post(f"/me/drafts/{draft['id']}/approve", headers=headers, json={}).status_code == 409
    get("/me/auto-reply")
    post("/me/auto-reply", dict(channel="telegram", auto_reply_enabled=False))
    group = get("/me/telegram/chats")[0]
    call("PATCH", "/me/telegram/chats/{id}", key=group["id"], json={"muted":True})
    get("/me/telegram/overview")
    get("/me/telegram/connect-link")
    post("/webhook/telegram", {"update_id": 18}, headers={"X-Telegram-Bot-Api-Secret-Token":"test-tg-webhook-secret"})
    get("/webhook/whatsapp", params={"hub.mode":"subscribe", "hub.verify_token":"test-verify","hub.challenge":"ok"})
    post("/webhook/whatsapp", {"entry":[]})

    contact = post("/me/personal/chats/manual", dict(phone="919999000011"))
    get("/me/personal/chats")
    call("PATCH", "/me/personal/chats/{id}", key=contact["id"], json={"enabled":False})
    tg = "/me/personal/telegram/"
    get(tg+"status")
    get(tg+"qr/status")
    for route, name, body in [
        ("qr/start","start_qr_login",{}),
        ("2fa","submit_2fa_password",{"password":"example"}),
        ("phone/start","start_phone_login",{"phone":"+919999000011"}),
        ("phone/verify","verify_phone_login",{"code":"12345"}),
        ("sync-chats","sync_dialogs",None),
        ("disconnect","disconnect",None),
    ]:
        fake = AsyncMock(return_value=[] if name == "sync_dialogs" else {"status":"ok"})
        monkeypatch.setattr(personal_chats.telethon_manager, name, fake)
        post(tg+route, body)
        fake.assert_awaited_once()

    async def bridge(*args, **kwargs):
        return httpx.Response(200, request=httpx.Request("GET","http://test/"), json={"chats":[],"status":"connected"})
    monkeypatch.setattr(httpx.AsyncClient, "get", bridge)
    monkeypatch.setattr(httpx.AsyncClient, "post", bridge)
    wa = "/me/personal/whatsapp/"
    assert get(wa+"status")["status"] == "connected"
    for route in ("connect","sync-chats","disconnect"):
        post(wa+route)
    internal = {"X-Bridge-Secret":"local-bridge"}
    post("/internal/whatsapp-bridge/chats", dict(user_id=demo["username"],chats=[]), headers=internal)
    post("/internal/whatsapp-bridge/message", dict(user_id=demo["username"],chat_id="unselected",text="test",message_id="1"), headers=internal)
    call("DELETE", "/me/data")
    client.cookies.clear()
    assert seen == {(method, path) for path, ops in schema.items() for method in ops}
