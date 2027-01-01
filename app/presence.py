from __future__ import annotations

import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

DB_PATH = Path("data/visitors.sqlite")
ONLINE_SEC = 75


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _connect() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS visitors (
            visitor_key TEXT PRIMARY KEY,
            telegram_id TEXT NOT NULL DEFAULT '',
            name TEXT NOT NULL DEFAULT '',
            username TEXT NOT NULL DEFAULT '',
            first_seen TEXT NOT NULL,
            last_seen TEXT NOT NULL,
            visits INTEGER NOT NULL DEFAULT 1
        )
        """
    )
    conn.commit()
    return conn


def _clean(value: str, limit: int) -> str:
    return " ".join(str(value or "").split())[:limit]


def touch(
    *,
    telegram_id: str = "",
    name: str = "",
    username: str = "",
    guest_id: str = "",
) -> None:
    telegram_id = _clean(telegram_id, 32)
    guest_id = "".join(ch for ch in guest_id if ch.isalnum() or ch in "-_")[:64]
    if telegram_id:
        key = f"tg:{telegram_id}"
        display = _clean(name, 80) or "Пользователь Telegram"
        handle = _clean(username, 64).lstrip("@")
    elif guest_id:
        key = f"guest:{guest_id}"
        display = "Гость"
        handle = ""
    else:
        return
    now = _now().isoformat()
    with _connect() as conn:
        row = conn.execute(
            "SELECT last_seen, visits FROM visitors WHERE visitor_key = ?",
            (key,),
        ).fetchone()
        if row:
            last = datetime.fromisoformat(row["last_seen"])
            visits = int(row["visits"] or 1)
            if _now() - last > timedelta(minutes=30):
                visits += 1
            conn.execute(
                """
                UPDATE visitors
                SET name = ?, username = ?, last_seen = ?, visits = ?
                WHERE visitor_key = ?
                """,
                (display, handle, now, visits, key),
            )
        else:
            conn.execute(
                """
                INSERT INTO visitors(
                    visitor_key, telegram_id, name, username, first_seen, last_seen, visits
                ) VALUES (?, ?, ?, ?, ?, ?, 1)
                """,
                (key, telegram_id, display, handle, now, now),
            )
        conn.commit()


def snapshot() -> dict[str, Any]:
    cutoff = (_now() - timedelta(seconds=ONLINE_SEC)).isoformat()
    with _connect() as conn:
        total = conn.execute("SELECT COUNT(*) AS n FROM visitors").fetchone()["n"]
        rows = conn.execute(
            """
            SELECT telegram_id, name, username, last_seen
            FROM visitors
            WHERE last_seen >= ?
            ORDER BY last_seen DESC
            """,
            (cutoff,),
        ).fetchall()
    online = [
        {
            "telegram_id": row["telegram_id"],
            "name": row["name"] or "Гость",
            "username": row["username"],
            "last_seen": row["last_seen"],
        }
        for row in rows
    ]
    return {"online": online, "online_count": len(online), "total": int(total)}
