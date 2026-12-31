from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from app.store import connect

PHOTO_DIR = Path("data/catalog_photos")
CATEGORIES = (
    "Футболки",
    "Лонгсливы",
    "Свитшоты",
    "Худи",
    "Свитеры",
    "Джинсы",
    "Шорты",
    "Штаны",
    "Куртки",
    "Обувь",
    "Сумки",
    "Шапки",
    "Аксессуары",
    "Другое",
)


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def guess_category(title: str) -> str:
    text = title.lower()
    rules = (
        ("Худи", ("худи", "hoodie")),
        ("Свитшоты", ("свитшот", "sweatshirt", "crewneck")),
        ("Свитеры", ("свитер", "sweater", "knit")),
        ("Футболки", ("футболк", "поло", "polo", "t-shirt", "tshirt", " tee")),
        ("Лонгсливы", ("лонгслив", "longsleeve", "long sleeve")),
        ("Джинсы", ("джинс", "jeans")),
        ("Шорты", ("шорт", "shorts")),
        ("Штаны", ("штаны", "брюк", "pants", "trousers")),
        ("Куртки", ("куртк", "пуховик", "ветровк", "jacket", "coat", "пальто")),
        ("Обувь", ("кроссов", "кеды", "ботин", "туфл", "обув", "sneaker", "runner")),
        ("Сумки", ("сумк", "рюкзак", "бананк")),
        ("Шапки", ("шапк", "бини", "beanie", "кепк", "панам")),
        ("Аксессуары", ("ремен", "очк", "шарф", "часы", "картхолдер", "кардхолдер", "кошел", "портмоне")),
    )
    for category, words in rules:
        for word in words:
            if word in {"поло", "polo"}:
                if re.search(rf"(?<!\w){re.escape(word)}(?!\w)", text):
                    return category
            elif word in text:
                return category
    return "Другое"


def _photo_name(value: str) -> str:
    return Path((value or "").split("?", 1)[0]).name


def _photo_url(name: str) -> str:
    clean = _photo_name(name)
    if not clean:
        return ""
    path = PHOTO_DIR / clean
    stamp = int(path.stat().st_mtime) if path.is_file() else 0
    return f"/photos/{clean}?v={stamp}"


def _thumb_name(name: str) -> str:
    clean = _photo_name(name)
    if not clean:
        return ""
    return f"{Path(clean).stem}_thumb.jpg"


def _thumb_url(name: str) -> str:
    thumb = _thumb_name(name)
    if thumb and (PHOTO_DIR / thumb).is_file():
        return _photo_url(thumb)
    return _photo_url(name)


def _row(row: Any) -> dict[str, Any]:
    photo = row["photo"] or ""
    gallery = []
    try:
        gallery = json.loads(row["gallery"] or "[]")
    except (json.JSONDecodeError, KeyError, IndexError):
        gallery = []
    names = [name for name in gallery if name]
    photo_url = _photo_url(photo)
    photos = [_photo_url(name) for name in names]
    if photo_url and photo_url not in photos:
        photos.insert(0, photo_url)
        names.insert(0, photo)
    thumbs = [_thumb_url(name) for name in names] or ([_thumb_url(photo)] if photo else [])
    return {
        "id": row["id"],
        "title": row["title"],
        "category": row["category"],
        "price": row["price"],
        "description": row["description"] or "",
        "size": row["size"] if "size" in row.keys() else "",
        "condition": row["condition"] if "condition" in row.keys() else "",
        "quantity": int(row["quantity"] or 0) if "quantity" in row.keys() else 0,
        "photo": photo_url or (photos[0] if photos else ""),
        "thumb": _thumb_url(photo or (gallery[0] if gallery else "")),
        "photos": photos,
        "thumbs": thumbs,
        "channel_message_id": row["channel_message_id"] if "channel_message_id" in row.keys() else None,
        "in_stock": bool(row["in_stock"]) if "in_stock" in row.keys() else True,
        "created_at": row["created_at"],
    }


def ensure_ready() -> None:
    PHOTO_DIR.mkdir(parents=True, exist_ok=True)
    with connect() as conn:
        conn.execute(
            """
            DELETE FROM catalog_items
            WHERE source = 'manual'
              AND channel_message_id IS NULL
              AND title IN (
                'Шерстяное пальто',
                'Кожаные кроссовки',
                'Городской рюкзак',
                'Часы на кожаном ремне',
                'Беспроводные наушники',
                'Настольная лампа',
                'Тестовая сумка'
              )
            """
        )
        conn.commit()
    recategorize_items()


def recategorize_items() -> None:
    with connect() as conn:
        rows = conn.execute("SELECT id, title, category FROM catalog_items").fetchall()
        for row in rows:
            category = guess_category(row["title"])
            if category != row["category"]:
                conn.execute(
                    "UPDATE catalog_items SET category = ? WHERE id = ?",
                    (category, row["id"]),
                )
        conn.commit()


def list_items(
    query: str = "",
    category: str = "",
    stock_only: bool = True,
    sort: str = "default",
) -> list[dict[str, Any]]:
    sql = "SELECT * FROM catalog_items WHERE 1=1"
    params: list[Any] = []
    if stock_only:
        sql += " AND in_stock = 1"
    if category:
        sql += " AND category = ?"
        params.append(category)
    if query:
        sql += " AND (title LIKE ? OR description LIKE ? OR category LIKE ? OR size LIKE ?)"
        like = f"%{query}%"
        params.extend([like, like, like, like])
    if sort == "new":
        sql += " ORDER BY COALESCE(channel_message_id, 0) DESC, id DESC"
    elif sort == "price_asc":
        sql += " ORDER BY price IS NULL, price ASC, id DESC"
    elif sort == "price_desc":
        sql += " ORDER BY price IS NULL, price DESC, id DESC"
    else:
        sql += " ORDER BY id DESC"
    with connect() as conn:
        rows = conn.execute(sql, params).fetchall()
    return [_row(row) for row in rows]


def get_item(item_id: int) -> dict[str, Any] | None:
    with connect() as conn:
        row = conn.execute("SELECT * FROM catalog_items WHERE id = ?", (item_id,)).fetchone()
    return _row(row) if row else None


def get_by_channel_message(message_id: int) -> dict[str, Any] | None:
    with connect() as conn:
        row = conn.execute(
            "SELECT * FROM catalog_items WHERE channel_message_id = ?",
            (message_id,),
        ).fetchone()
    return _row(row) if row else None


def categories() -> list[str]:
    with connect() as conn:
        rows = conn.execute(
            "SELECT DISTINCT category FROM catalog_items WHERE in_stock = 1 ORDER BY category"
        ).fetchall()
    found = [row["category"] for row in rows]
    ordered = [name for name in CATEGORIES if name in found]
    extra = [name for name in found if name not in CATEGORIES]
    return ordered + extra


def add_item(
    title: str,
    category: str,
    price: int | None,
    description: str,
    photo: str = "",
    size: str = "",
    condition: str = "",
    gallery: list[str] | None = None,
    channel_message_id: int | None = None,
    source: str = "manual",
    quantity: int = 0,
) -> dict[str, Any]:
    with connect() as conn:
        cursor = conn.execute(
            """
            INSERT INTO catalog_items(
                title, category, price, description, photo, created_at,
                size, condition, gallery, channel_message_id, in_stock, source, quantity
            )
            VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
            """,
            (
                title,
                category,
                price,
                description,
                photo,
                _now(),
                size,
                condition,
                json.dumps(gallery or ([photo] if photo else []), ensure_ascii=False),
                channel_message_id,
                source,
                int(quantity or 0),
            ),
        )
        conn.commit()
        item_id = int(cursor.lastrowid)
    item = get_item(item_id)
    assert item is not None
    return item


def update_item(
    item_id: int,
    title: str,
    category: str,
    price: int | None,
    description: str,
    photo: str | None = None,
    size: str | None = None,
    condition: str | None = None,
    gallery: list[str] | None = None,
    channel_message_id: int | None = None,
    in_stock: bool | None = None,
    quantity: int | None = None,
) -> dict[str, Any] | None:
    current = get_item(item_id)
    if not current:
        return None
    photo_name = _photo_name(current["photo"]) if photo is None else _photo_name(photo)
    gallery_names = gallery
    if gallery_names is None:
        gallery_names = [_photo_name(path) for path in current.get("photos") or []]
    else:
        gallery_names = [_photo_name(path) for path in gallery_names]
    with connect() as conn:
        conn.execute(
            """
            UPDATE catalog_items
            SET title = ?, category = ?, price = ?, description = ?, photo = ?,
                size = ?, condition = ?, gallery = ?,
                channel_message_id = COALESCE(?, channel_message_id),
                in_stock = COALESCE(?, in_stock),
                quantity = ?
            WHERE id = ?
            """,
            (
                title,
                category,
                price,
                description,
                photo_name,
                current["size"] if size is None else size,
                current["condition"] if condition is None else condition,
                json.dumps(gallery_names, ensure_ascii=False),
                channel_message_id,
                None if in_stock is None else int(in_stock),
                int(current.get("quantity") or 0) if quantity is None else int(quantity),
                item_id,
            ),
        )
        conn.commit()
    return get_item(item_id)


def mark_missing(keep_message_ids: set[int]) -> int:
    with connect() as conn:
        rows = conn.execute(
            """
            SELECT id, channel_message_id FROM catalog_items
            WHERE source = 'channel' AND in_stock = 1 AND channel_message_id IS NOT NULL
            """
        ).fetchall()
        hidden = 0
        for row in rows:
            if int(row["channel_message_id"]) not in keep_message_ids:
                conn.execute("UPDATE catalog_items SET in_stock = 0 WHERE id = ?", (row["id"],))
                hidden += 1
        conn.commit()
    return hidden


def delete_item(item_id: int) -> bool:
    item = get_item(item_id)
    if not item:
        return False
    names = {_photo_name(item["photo"])}
    names.update(_photo_name(path) for path in item.get("photos") or [])
    with connect() as conn:
        conn.execute("DELETE FROM catalog_items WHERE id = ?", (item_id,))
        conn.commit()
    for name in names:
        if not name:
            continue
        for candidate in (name, _thumb_name(name)):
            path = PHOTO_DIR / candidate
            if path.is_file():
                path.unlink()
    return True


def make_thumb(name: str) -> None:
    src = PHOTO_DIR / _photo_name(name)
    if not src.is_file():
        return
    thumb = PHOTO_DIR / _thumb_name(src.name)
    if thumb.is_file() and thumb.stat().st_mtime >= src.stat().st_mtime:
        return
    try:
        from PIL import Image

        with Image.open(src) as image:
            image = image.convert("RGB")
            image.thumbnail((480, 480))
            image.save(thumb, "JPEG", quality=70)
        return
    except Exception:
        pass
    try:
        import subprocess

        subprocess.run(
            [
                "sips",
                "-Z",
                "480",
                "-s",
                "format",
                "jpeg",
                "-s",
                "formatOptions",
                "70",
                str(src),
                "--out",
                str(thumb),
            ],
            check=False,
            capture_output=True,
        )
    except Exception:
        return


def save_photo(item_id: int, filename: str, content: bytes, index: int = 0) -> str:
    PHOTO_DIR.mkdir(parents=True, exist_ok=True)
    suffix = Path(filename).suffix.lower()
    if suffix not in {".jpg", ".jpeg", ".png", ".webp", ".gif"}:
        suffix = ".jpg"
    name = f"{item_id}_{index}{suffix}"
    (PHOTO_DIR / name).write_bytes(content)
    make_thumb(name)
    return name
