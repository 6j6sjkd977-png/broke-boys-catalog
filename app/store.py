import json
import sqlite3
from pathlib import Path
from typing import Any

DB_PATH = Path("data/state.sqlite")
_builtin_set = set


def connect() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS kv (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS catalog_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            category TEXT NOT NULL,
            price INTEGER,
            description TEXT NOT NULL DEFAULT '',
            photo TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL
        )
        """
    )
    columns = {row["name"] for row in conn.execute("PRAGMA table_info(catalog_items)")}
    extras = {
        "size": "TEXT NOT NULL DEFAULT ''",
        "condition": "TEXT NOT NULL DEFAULT ''",
        "gallery": "TEXT NOT NULL DEFAULT '[]'",
        "channel_message_id": "INTEGER",
        "in_stock": "INTEGER NOT NULL DEFAULT 1",
        "source": "TEXT NOT NULL DEFAULT 'manual'",
        "quantity": "INTEGER NOT NULL DEFAULT 0",
    }
    for name, spec in extras.items():
        if name not in columns:
            conn.execute(f"ALTER TABLE catalog_items ADD COLUMN {name} {spec}")
    conn.commit()
    return conn


def get(key: str, default: Any = None) -> Any:
    with connect() as conn:
        row = conn.execute("SELECT value FROM kv WHERE key = ?", (key,)).fetchone()
    if not row:
        return default
    return json.loads(row["value"])


def set(key: str, value: Any) -> None:
    with connect() as conn:
        conn.execute(
            "INSERT INTO kv(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            (key, json.dumps(value, ensure_ascii=False)),
        )
        conn.commit()


def seen_message(message_id: str) -> bool:
    ids = _builtin_set(get("seen_messages", []))
    return message_id in ids


def mark_seen(message_id: str) -> None:
    ids = get("seen_messages", [])
    if message_id not in ids:
        ids.append(message_id)
        set("seen_messages", ids[-4000:])


def map_telegram_to_chat(telegram_message_id: int, avito_chat_id: str) -> None:
    mapping = get("tg_to_chat", {})
    mapping[str(telegram_message_id)] = avito_chat_id
    set("tg_to_chat", mapping)


def chat_for_telegram(telegram_message_id: int) -> str | None:
    return get("tg_to_chat", {}).get(str(telegram_message_id))


def telegram_chats() -> list[str]:
    return [str(item) for item in get("telegram_chats", [])]


def add_telegram_chat(chat_id: str) -> bool:
    chat_id = str(chat_id)
    chats = telegram_chats()
    if chat_id in chats:
        return False
    chats.append(chat_id)
    set("telegram_chats", chats)
    return True


def remove_telegram_chat(chat_id: str) -> None:
    chat_id = str(chat_id)
    chats = [item for item in telegram_chats() if item != chat_id]
    set("telegram_chats", chats)


def seen_vinted(item_id: str) -> bool:
    return item_id in get("vinted_seen", [])


def mark_vinted(item_ids: list[str]) -> None:
    seen = get("vinted_seen", [])
    known = _builtin_set(seen)
    for item_id in item_ids:
        if item_id not in known:
            seen.append(item_id)
            known.add(item_id)
    set("vinted_seen", seen[-8000:])


def vinted_bootstrapped(brand_id: str) -> bool:
    return brand_id in get("vinted_bootstrapped", [])


def mark_vinted_bootstrapped(brand_id: str) -> None:
    brands = get("vinted_bootstrapped", [])
    if brand_id not in brands:
        brands.append(brand_id)
        set("vinted_bootstrapped", brands)
