import asyncio
from unittest.mock import AsyncMock, Mock, patch

from sqlmodel import Session
from app.database import engine
from app.services.telethon_manager import TelethonManager, _upsert_connector


def test_stored_session_is_not_proof_of_delivery():
    manager = TelethonManager()
    with Session(engine) as db:
        _upsert_connector(db, user_id="offline", status="connected")
    assert manager.get_status("offline")["status"] == "disconnected"
    client = Mock()
    manager._clients["offline"] = client
    client.is_connected.return_value = False
    assert manager.get_qr_status("offline")["status"] == "reconnecting"
    client.is_connected.return_value = True
    assert manager.get_status("offline")["status"] == "connected"


def test_expired_qr_refreshes_then_closes():
    async def scenario():
        manager = TelethonManager()
        qr = Mock(url="initial")
        qr.wait = AsyncMock(side_effect=asyncio.TimeoutError)
        qr.recreate = AsyncMock()
        client = AsyncMock()
        client.qr_login.return_value = qr
        with patch("app.services.telethon_manager.TelegramClient", return_value=client):
            await manager.start_qr_login("expire", 123, "test")
            await manager._pending_qr["expire"]["task"]
        assert qr.recreate.await_count == 3
        status = manager.get_qr_status("expire")
        assert status["status"] == "error"
        assert status["qr_url"] is None
        assert "expired" in status["error"]
        client.disconnect.assert_awaited_once()

    asyncio.run(scenario())
