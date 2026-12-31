from email.message import EmailMessage
import logging
import os
import smtplib

import requests

logger = logging.getLogger("ai_twin.email")


def send_otp_email(to_email: str, otp: str) -> tuple[bool, str | None]:
    """
    Send a 6-digit OTP verification email.
    Priority:
      1. Brevo HTTP API (BREVO_API_KEY)
      2. Standard SMTP (SMTP_HOST, SMTP_USER, SMTP_PASSWORD)
      3. Local console print (non-production only)
    """
    brevo_key = os.getenv("BREVO_API_KEY")
    sender_email = os.getenv("OTP_SENDER_EMAIL") or os.getenv("SMTP_FROM") or "singhyash0804@gmail.com"
    subject = "Your TwinLabs verification code"
    body = f"Your OTP for TwinLabs is: {otp}. It expires in 10 minutes."

    if brevo_key:
        try:
            response = requests.post(
                "https://api.brevo.com/v3/smtp/email",
                headers={
                    "api-key": brevo_key,
                    "Content-Type": "application/json",
                },
                json={
                    "sender": {"name": "TwinLabs", "email": sender_email},
                    "to": [{"email": to_email}],
                    "subject": subject,
                    "textContent": body,
                },
                timeout=10,
            )
            if response.status_code not in (200, 201):
                return False, response.text
            return True, None
        except Exception as exc:
            logger.exception("Brevo OTP send failed for %s", to_email)
            return False, str(exc)

    smtp_host = os.getenv("SMTP_HOST")
    smtp_user = os.getenv("SMTP_USER")
    smtp_password = os.getenv("SMTP_PASSWORD")
    if smtp_host and smtp_user and smtp_password:
        try:
            smtp_port = int(os.getenv("SMTP_PORT", "587"))
            msg = EmailMessage()
            msg["Subject"] = subject
            msg["From"] = os.getenv("SMTP_FROM") or smtp_user
            msg["To"] = to_email
            msg.set_content(body)
            with smtplib.SMTP(smtp_host, smtp_port, timeout=10) as server:
                server.starttls()
                server.login(smtp_user, smtp_password)
                server.send_message(msg)
            return True, None
        except Exception as exc:
            logger.exception("SMTP OTP send failed for %s", to_email)
            return False, str(exc)

    if os.getenv("ENVIRONMENT", "development").lower() != "production":
        print(f"\n[DEV OTP] Verification code for {to_email}: {otp}\n")
        return True, None

    return False, "Email provider not configured (set BREVO_API_KEY or SMTP_* vars)"
