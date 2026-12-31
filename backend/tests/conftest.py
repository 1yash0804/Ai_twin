import os
from pathlib import Path
import sys
import tempfile

# Ensure backend root is importable
BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

# Configure isolated temporary SQLite DB before importing app modules (idempotent across double imports)
if "TWINLABS_TEST_DB_INITIALIZED" not in os.environ:
    _tmp_dir = tempfile.mkdtemp(prefix="twinlabs_pytest_")
    os.environ["DATABASE_URL"] = f"sqlite:///{Path(_tmp_dir) / 'test.db'}"
    os.environ["TWINLABS_TEST_DB_INITIALIZED"] = "1"
os.environ["SECRET_KEY"] = "test-secret-key-for-pytest-only-32bytes-min"
os.environ["ENVIRONMENT"] = "development"
os.environ["ENABLE_TELEGRAM_POLLING"] = "false"
os.environ["TELEGRAM_WEBHOOK_SECRET"] = "test-tg-webhook-secret"
os.environ["TELEGRAM_BOT_USERNAME"] = "test_twinlabs_bot"
os.environ["GLOBAL_RATE_LIMIT_MAX"] = "1000"
os.environ.pop("WHATSAPP_APP_SECRET", None)

from fastapi.testclient import TestClient  # noqa: E402
import pytest  # noqa: E402

from app.database import create_db_and_tables  # noqa: E402
from main import app  # noqa: E402

# Prevent pytest from sending real OTP emails via credentials loaded from .env
for _email_env in ("BREVO_API_KEY", "SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD"):
    os.environ.pop(_email_env, None)


@pytest.fixture(scope="session", autouse=True)
def init_test_db():
    create_db_and_tables()
    yield


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        yield c


def register_and_login(client: TestClient, username: str, email: str, password: str = "Pass1234!") -> dict[str, str]:
    client.post(
        "/users/",
        json={"username": username, "email": email, "password": password},
    )
    resp = client.post("/token", data={"username": username, "password": password})
    assert resp.status_code == 200, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
