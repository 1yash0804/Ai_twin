import base64
import json
import os
from typing import Any

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from cryptography.hazmat.primitives.ciphers.aead import AESGCM


def validate_public_key_pem(public_key_pem: str) -> bool:
    """Validate that the provided string is a valid RSA public key (>= 2048 bits)."""
    try:
        key = serialization.load_pem_public_key(public_key_pem.encode("utf-8"))
        return isinstance(key, rsa.RSAPublicKey) and key.key_size >= 2048
    except Exception:
        return False


def encrypt_for_user_vault(public_key_pem: str, payload: dict[str, Any]) -> dict[str, str]:
    """
    Hybrid-encrypt a JSON-serializable dict for a user's local-first vault.
    - Generates an ephemeral 256-bit AES-GCM key + 96-bit IV.
    - Encrypts the JSON payload with AES-256-GCM.
    - Wraps the AES key with the user's RSA-OAEP (SHA-256) public key.
    The server never holds the private key and cannot decrypt the returned blob.
    """
    public_key = serialization.load_pem_public_key(public_key_pem.encode("utf-8"))
    if not isinstance(public_key, rsa.RSAPublicKey):
        raise ValueError("Vault public key must be an RSA public key")

    aes_key = os.urandom(32)  # 256-bit AES key
    iv = os.urandom(12)       # 96-bit GCM nonce

    plaintext = json.dumps(payload, default=str).encode("utf-8")
    ciphertext = AESGCM(aes_key).encrypt(iv, plaintext, None)

    encrypted_key = public_key.encrypt(
        aes_key,
        padding.OAEP(
            mgf=padding.MGF1(algorithm=hashes.SHA256()),
            algorithm=hashes.SHA256(),
            label=None,
        ),
    )

    return {
        "encrypted_key": base64.b64encode(encrypted_key).decode("ascii"),
        "iv": base64.b64encode(iv).decode("ascii"),
        "ciphertext": base64.b64encode(ciphertext).decode("ascii"),
        "alg": "RSA-OAEP-256+AES-256-GCM",
    }
