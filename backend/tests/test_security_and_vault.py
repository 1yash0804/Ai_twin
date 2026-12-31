import base64
import json

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from sqlmodel import Session

from app.core.tools import safe_eval_math
from app.core.vault_crypto import encrypt_for_user_vault, validate_public_key_pem
from app.database import engine
from app.models import EncryptedRelayItem
from tests.conftest import register_and_login


def _generate_rsa_pair(bits: int = 2048):
    priv = rsa.generate_private_key(public_exponent=65537, key_size=bits)
    pub_pem = priv.public_key().public_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    ).decode("utf-8")
    return priv, pub_pem


def test_safe_calculator_allows_math_and_blocks_injection():
    assert safe_eval_math("(12 + 8) * 3 / 2") == 30.0
    assert safe_eval_math("2 ** 10") == 1024.0
    for malicious in [
        "__import__('os').system('echo pwned')",
        "open('/etc/passwd').read()",
        "2 ** 10000",
        "lambda x: x",
    ]:
        try:
            safe_eval_math(malicious)
            assert False, f"Expected ValueError/SyntaxError for: {malicious}"
        except (ValueError, SyntaxError):
            pass


def test_hybrid_vault_encrypt_decrypt_roundtrip_and_key_validation():
    weak_priv, weak_pem = _generate_rsa_pair(bits=1024)
    assert weak_priv is not None
    assert validate_public_key_pem(weak_pem) is False
    assert validate_public_key_pem("not-a-valid-pem") is False

    priv, pub_pem = _generate_rsa_pair(bits=2048)
    assert validate_public_key_pem(pub_pem) is True

    secret_payload = {"title": "Send deck to Riya", "due_date": "2026-12-20", "priority": "high"}
    sealed = encrypt_for_user_vault(pub_pem, secret_payload)
    assert sealed["alg"] == "RSA-OAEP-256+AES-256-GCM"
    assert "Riya" not in sealed["ciphertext"]

    raw_aes = priv.decrypt(
        base64.b64decode(sealed["encrypted_key"]),
        padding.OAEP(
            mgf=padding.MGF1(algorithm=hashes.SHA256()),
            algorithm=hashes.SHA256(),
            label=None,
        ),
    )
    plaintext = AESGCM(raw_aes).decrypt(
        base64.b64decode(sealed["iv"]),
        base64.b64decode(sealed["ciphertext"]),
        None,
    )
    assert json.loads(plaintext.decode("utf-8")) == secret_payload


def test_vault_pending_and_ack_wipe(client):
    headers = register_and_login(client, "vault_user_1", "vault1@test.local")
    _, pub_pem = _generate_rsa_pair(bits=2048)

    reg = client.post(
        "/me/vault/public-key",
        headers=headers,
        json={"public_key_pem": pub_pem, "wipe_server_plaintext": False},
    )
    assert reg.status_code == 200
    assert reg.json()["vault_enabled"] is True

    sealed = encrypt_for_user_vault(pub_pem, {"text": "Confidential note"})
    with Session(engine) as session:
        item = EncryptedRelayItem(
            user_id="vault_user_1",
            item_type="memory",
            source="telegram",
            **sealed,
        )
        session.add(item)
        session.commit()
        session.refresh(item)
        item_id = item.id

    pending = client.get("/me/vault/pending", headers=headers)
    assert pending.status_code == 200
    assert len(pending.json()) == 1

    ack = client.post("/me/vault/ack", headers=headers, json={"item_ids": [item_id]})
    assert ack.status_code == 200
    assert ack.json()["deleted"] == 1

    after = client.get("/me/vault/pending", headers=headers)
    assert after.json() == []


def test_multi_tenant_isolation(client):
    headers_a = register_and_login(client, "tenant_a", "a@test.local")
    headers_b = register_and_login(client, "tenant_b", "b@test.local")

    created = client.post(
        "/me/tasks",
        headers=headers_a,
        json={"title": "Private Task A", "description": "Only A should see this"},
    )
    assert created.status_code == 200
    task_id = created.json()["id"]

    # Tenant B cannot list, edit, or delete Tenant A's task
    assert all(t["id"] != task_id for t in client.get("/me/tasks", headers=headers_b).json())
    assert client.patch(f"/me/tasks/{task_id}", headers=headers_b, json={"status": "done"}).status_code == 404
    assert client.delete(f"/me/tasks/{task_id}", headers=headers_b).status_code == 404


def test_otp_rate_limiting_and_attempt_lockout(client):
    email = "ratelimit_otp@test.local"
    for i in range(5):
        resp = client.post(
            "/auth/request-signup-otp",
            json={"username": f"otpuser_{i}", "email": email, "password": "Password123!"},
        )
        assert resp.status_code == 200

    # 6th request inside 5-minute window must be rate-limited
    blocked = client.post(
        "/auth/request-signup-otp",
        json={"username": "otpuser_6", "email": email, "password": "Password123!"},
    )
    assert blocked.status_code == 429

    # 5 bad OTP attempts trigger lockout on verification
    for _ in range(5):
        bad = client.post("/auth/verify-signup-otp", json={"email": email, "otp": "000000"})
        assert bad.status_code == 400
    locked = client.post("/auth/verify-signup-otp", json={"email": email, "otp": "000000"})
    assert locked.status_code == 429
