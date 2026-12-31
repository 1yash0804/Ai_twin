import base64
import hashlib
import os
import secrets

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

_VERSION_PREFIX = "v1:"


def _derive_key() -> bytes:
    secret = os.getenv("SESSION_ENCRYPTION_KEY") or os.getenv("SECRET_KEY")
    if not secret:
        raise RuntimeError("SECRET_KEY is required to encrypt personal chat sessions.")
    return hashlib.sha256(f"twinlabs:session:v1:{secret}".encode("utf-8")).digest()


def encrypt_secret_blob(plaintext: str) -> str:
    """Encrypt a sensitive session string with AES-256-GCM keyed from SECRET_KEY."""
    aesgcm = AESGCM(_derive_key())
    nonce = secrets.token_bytes(12)
    ciphertext = aesgcm.encrypt(nonce, plaintext.encode("utf-8"), None)
    encoded = base64.urlsafe_b64encode(nonce + ciphertext).decode("ascii")
    return f"{_VERSION_PREFIX}{encoded}"


def decrypt_secret_blob(blob: str) -> str:
    """Decrypt an AES-256-GCM encrypted session blob produced by encrypt_secret_blob."""
    if not blob or not blob.startswith(_VERSION_PREFIX):
        raise ValueError("Invalid encrypted session format")
    raw = base64.urlsafe_b64decode(blob[len(_VERSION_PREFIX) :].encode("ascii"))
    if len(raw) < 28:
        raise ValueError("Encrypted session blob is truncated")
    nonce, ciphertext = raw[:12], raw[12:]
    aesgcm = AESGCM(_derive_key())
    plaintext = aesgcm.decrypt(nonce, ciphertext, None)
    return plaintext.decode("utf-8")
