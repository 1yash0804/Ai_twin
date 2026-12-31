from datetime import datetime, timedelta
import os
import httpx
from sqlmodel import Session, select
from app.database import engine
from app.models import EncryptedRelayItem, InboundMessage, Task, User

try:
    from apscheduler.schedulers.background import BackgroundScheduler
except ModuleNotFoundError:
    BackgroundScheduler = None

scheduler = BackgroundScheduler() if BackgroundScheduler else None


def purge_raw_payloads():
    """Wipe raw_payload for messages older than 24 hours."""
    cutoff = datetime.utcnow() - timedelta(hours=24)

    with Session(engine) as session:
        messages = session.exec(
            select(InboundMessage).where(
                InboundMessage.created_at < cutoff,
                InboundMessage.raw_payload_purged == False,
            )
        ).all()

        count = 0
        for msg in messages:
            msg.raw_payload = "[purged]"
            msg.raw_payload_purged = True
            msg.purged_at = datetime.utcnow()
            session.add(msg)
            count += 1

        session.commit()
        if count:
            print(f"[purge] Cleared {count} raw payloads")


def send_daily_digests():
    """Send a daily Telegram summary of pending tasks (or pending encrypted vault items)."""
    bot_token = os.getenv("TELEGRAM_BOT_TOKEN")
    if not bot_token:
        return
    api_url = f"https://api.telegram.org/bot{bot_token}/sendMessage"

    with Session(engine) as session:
        users = session.exec(
            select(User).where(
                User.daily_digest_enabled == True,
                User.bot_paused == False,
                User.telegram_chat_id != None,
            )
        ).all()

        for user in users:
            if not user.telegram_chat_id:
                continue

            if user.vault_enabled:
                pending_relay = session.exec(
                    select(EncryptedRelayItem).where(
                        EncryptedRelayItem.user_id == user.username
                    )
                ).all()
                if not pending_relay:
                    continue
                task_n = sum(1 for r in pending_relay if r.item_type == "task")
                mem_n = sum(1 for r in pending_relay if r.item_type == "memory")
                text = (
                    f"🔐 Daily TwinLabs Vault Digest\n\n"
                    f"You have {task_n} encrypted task(s) and {mem_n} encrypted memory item(s) waiting to sync.\n"
                    f"Open your dashboard to decrypt and save them to your local device."
                )
            else:
                pending_tasks = session.exec(
                    select(Task).where(
                        Task.user_id == user.username,
                        Task.status.in_(["pending", "needs_review"]),
                    )
                ).all()
                if not pending_tasks:
                    continue
                lines = [
                    f"• {t.title or t.description[:60]}" + (f" (due: {t.due_date})" if t.due_date else "")
                    for t in pending_tasks[:8]
                ]
                text = (
                    f"☀️ Daily TwinLabs Digest\n\n"
                    f"You have {len(pending_tasks)} open task(s):\n"
                    + "\n".join(lines)
                )

            try:
                httpx.post(
                    api_url,
                    json={"chat_id": int(user.telegram_chat_id), "text": text},
                    timeout=10.0,
                )
            except Exception as exc:
                print(f"[digest] Failed for {user.username}: {exc}")


def start_purge_scheduler():
    if not scheduler:
        print("[purge] APScheduler not installed — periodic purge disabled")
        return

    scheduler.add_job(
        purge_raw_payloads,
        trigger="interval",
        hours=1,
        id="purge_raw_payloads",
        replace_existing=True,
    )
    scheduler.add_job(
        send_daily_digests,
        trigger="cron",
        hour=8,
        minute=0,
        id="send_daily_digests",
        replace_existing=True,
    )
    if scheduler.running:
        return
    scheduler.start()
    print("[purge] Scheduler started (hourly purge + 08:00 UTC daily digest)")
