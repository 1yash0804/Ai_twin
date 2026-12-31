"""Automated atomic database backup with gzip compression and retention pruning."""

import argparse
from datetime import datetime, timezone
import gzip
import os
from pathlib import Path
import shutil
import sqlite3
import subprocess
import tempfile

from dotenv import load_dotenv

BACKEND_ROOT = Path(__file__).resolve().parents[1]


def _prune_old_backups(backup_dir: Path, keep: int) -> list[Path]:
    files = sorted(
        [p for p in backup_dir.glob("twinlabs_*.gz") if p.is_file()],
        key=lambda p: p.stat().st_mtime,
        reverse=True,
    )
    removed: list[Path] = []
    for old in files[keep:]:
        old.unlink(missing_ok=True)
        removed.append(old)
    return removed


def create_backup(
    database_url: str | None = None,
    output_dir: Path | None = None,
    keep: int = 7,
) -> Path:
    db_url = database_url or os.getenv("DATABASE_URL", "sqlite:///./database.db")
    backup_dir = output_dir or (BACKEND_ROOT / "backups")
    backup_dir.mkdir(parents=True, exist_ok=True)
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")

    if db_url.startswith("sqlite:///"):
        raw_path = db_url[len("sqlite:///") :]
        source_path = Path(raw_path)
        if not source_path.is_absolute():
            source_path = (BACKEND_ROOT / source_path).resolve()
        if not source_path.exists():
            raise FileNotFoundError(f"SQLite database not found: {source_path}")

        dest_gz = backup_dir / f"twinlabs_{timestamp}.db.gz"
        with tempfile.NamedTemporaryFile(suffix=".db", delete=False) as tmp:
            tmp_path = Path(tmp.name)
        try:
            src_conn = sqlite3.connect(str(source_path))
            dst_conn = sqlite3.connect(str(tmp_path))
            try:
                src_conn.backup(dst_conn)
            finally:
                dst_conn.close()
                src_conn.close()
            with tmp_path.open("rb") as src_f, gzip.open(dest_gz, "wb", compresslevel=6) as gz_f:
                shutil.copyfileobj(src_f, gz_f)
        finally:
            tmp_path.unlink(missing_ok=True)
    elif db_url.startswith(("postgres://", "postgresql://")):
        pg_dump = shutil.which("pg_dump")
        if not pg_dump:
            raise RuntimeError("pg_dump binary not found on PATH")
        dest_gz = backup_dir / f"twinlabs_{timestamp}.sql.gz"
        proc = subprocess.run(
            [pg_dump, "--no-owner", "--no-privileges", db_url],
            check=True,
            capture_output=True,
        )
        with gzip.open(dest_gz, "wb", compresslevel=6) as gz_f:
            gz_f.write(proc.stdout)
    else:
        raise ValueError(f"Unsupported DATABASE_URL scheme for backup: {db_url.split(':', 1)[0]}")

    _prune_old_backups(backup_dir, keep=max(1, keep))
    return dest_gz


def main() -> None:
    load_dotenv(BACKEND_ROOT / ".env")
    parser = argparse.ArgumentParser(description="Create a compressed TwinLabs database backup.")
    parser.add_argument("--database-url", default=None, help="Override DATABASE_URL")
    parser.add_argument("--output-dir", default=None, help="Directory for .gz backup archives")
    parser.add_argument("--keep", type=int, default=7, help="Number of recent backups to retain")
    args = parser.parse_args()

    out_dir = Path(args.output_dir) if args.output_dir else None
    backup_path = create_backup(database_url=args.database_url, output_dir=out_dir, keep=args.keep)
    print(f"Backup created: {backup_path} ({backup_path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
