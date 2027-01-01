from __future__ import annotations

import asyncio
import json
import logging
import re
from html import unescape
from pathlib import Path
from typing import Any

import httpx

from app import catalog
from app.config import settings

log = logging.getLogger("avito-manager")
PHOTO_URLS_PATH = Path("data/catalog_photo_urls.json")
PUBLIC = "https://t.me/s/{username}"
PHOTO_RE = re.compile(r"https://cdn\d*\.telesco\.pe/file/[^\"')\s]+")
POST_RE = re.compile(r'data-post="[^"]+/(\d+)"')
TEXT_RE = re.compile(r'class="tgme_widget_message_text[^"]*"[^>]*>(.*?)</div>', re.S)
PRICE_RE = re.compile(
    r"(?:price|prise|цена)\s*[:\-]?\s*(\d[\d\s.]*)|(\d[\d\s.]*)\s*(?:₽|руб|💸)",
    re.I,
)
SIZE_RE = re.compile(r"(?:size|размер)\s*[:\-]?\s*([^\n<]+)", re.I)
COND_RE = re.compile(r"(?:cond|состояние)\s*[:\-]?\s*([^\n<]+)", re.I)


def _clean(html: str) -> str:
    text = unescape(re.sub(r"<br\s*/?>", "\n", html, flags=re.I))
    text = re.sub(r"<[^>]+>", "", text)
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def parse_caption(text: str) -> dict[str, Any]:
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    title = lines[0] if lines else "Вещь из канала"
    title = re.sub(r"#\S+", "", title).strip() or "Вещь из канала"
    price = None
    match = PRICE_RE.search(text.replace("\xa0", " "))
    if match:
        digits = re.sub(r"\D", "", match.group(1) or match.group(2) or "")
        if digits:
            price = int(digits)
    size = ""
    size_match = SIZE_RE.search(text)
    if size_match:
        size = size_match.group(1).strip(" .")
    condition = ""
    cond_match = COND_RE.search(text)
    if cond_match:
        condition = cond_match.group(1).strip(" .")
    return {
        "title": title[:120],
        "price": price,
        "size": size[:40],
        "condition": condition[:40],
        "description": text,
        "category": catalog.guess_category(title),
        "in_stock": _in_stock_caption(text),
    }


def _in_stock_caption(text: str) -> bool:
    lowered = text.lower()
    if "sold" in lowered or "продано" in lowered:
        return False
    markers = (
        settings.stock_hashtag.lower(),
        "#наличие",
        "в наличии",
        "актуальное наличие",
    )
    return any(marker in lowered for marker in markers)


def parse_public_page(html: str) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    pending_photos: list[str] = []
    for part in html.split("tgme_widget_message_wrap")[1:]:
        post = POST_RE.search(part)
        if not post:
            continue
        photos = []
        for url in PHOTO_RE.findall(part):
            if url not in photos:
                photos.append(url)
        text_match = TEXT_RE.search(part)
        text = _clean(text_match.group(1)) if text_match else ""
        if photos and not text:
            pending_photos.extend(photos)
            continue
        if pending_photos:
            photos = pending_photos + [url for url in photos if url not in pending_photos]
            pending_photos = []
        if not text:
            continue
        parsed = parse_caption(text)
        parsed.update(
            {
                "message_id": int(post.group(1)),
                "photos": photos,
                "sold": "SOLD" in part or "sold" in text.lower(),
            }
        )
        if parsed["sold"]:
            parsed["in_stock"] = False
        items.append(parsed)
    return items


async def fetch_public_posts(client: httpx.AsyncClient, pages: int = 12) -> list[dict[str, Any]]:
    username = settings.channel_username.lstrip("@")
    before: int | None = None
    found: dict[int, dict[str, Any]] = {}
    for _ in range(pages):
        url = PUBLIC.format(username=username)
        if before:
            url += f"?before={before}"
        response = await client.get(url)
        response.raise_for_status()
        page = parse_public_page(response.text)
        if not page:
            break
        ids = [item["message_id"] for item in page]
        new = 0
        for item in page:
            if item["message_id"] not in found:
                found[item["message_id"]] = item
                new += 1
        nxt = min(ids)
        if new == 0 or before == nxt:
            break
        before = nxt
        await asyncio.sleep(0.4)
    return list(found.values())


async def _download(client: httpx.AsyncClient, url: str) -> bytes:
    response = await client.get(url)
    response.raise_for_status()
    return response.content


def _product_photo_urls(post: dict[str, Any]) -> list[str]:
    urls = list(post.get("photos") or [])
    # В канале первым кадром часто стоит баннер магазина, обложкой берём фото вещи.
    if len(urls) > 1:
        urls = urls[1:]
    return urls


def _load_photo_urls() -> dict[str, list[str]]:
    if not PHOTO_URLS_PATH.is_file():
        return {}
    try:
        data = json.loads(PHOTO_URLS_PATH.read_text())
    except (OSError, json.JSONDecodeError):
        return {}
    return data if isinstance(data, dict) else {}


def _save_photo_urls(data: dict[str, list[str]]) -> None:
    PHOTO_URLS_PATH.parent.mkdir(parents=True, exist_ok=True)
    PHOTO_URLS_PATH.write_text(json.dumps(data, ensure_ascii=False))


def _photos_unchanged(item: dict[str, Any], urls: list[str]) -> bool:
    stored = _load_photo_urls().get(str(item.get("channel_message_id") or ""))
    if stored != urls:
        return False
    photos = item.get("photos") or []
    if len(photos) < len(urls):
        return False
    for path in photos[: len(urls)]:
        name = catalog._photo_name(path)
        if not name or not (catalog.PHOTO_DIR / name).is_file():
            return False
        catalog.make_thumb(name)
    return True


async def refresh_item_photos(
    client: httpx.AsyncClient,
    item: dict[str, Any],
    post: dict[str, Any],
) -> dict[str, Any]:
    urls = _product_photo_urls(post)
    if not urls:
        return item
    if _photos_unchanged(item, urls):
        return item
    gallery: list[str] = []
    for index, url in enumerate(urls):
        try:
            content = await _download(client, url)
        except Exception:
            log.exception("Не скачалось фото поста %s", post["message_id"])
            continue
        gallery.append(catalog.save_photo(item["id"], url, content, index))
    if not gallery:
        return item
    stored = _load_photo_urls()
    stored[str(post["message_id"])] = urls
    _save_photo_urls(stored)
    updated = catalog.update_item(
        item["id"],
        item["title"],
        item["category"],
        item["price"],
        item["description"],
        photo=gallery[0],
        gallery=gallery,
        size=item.get("size") or "",
        condition=item.get("condition") or "",
    )
    return updated or item


async def upsert_channel_item(client: httpx.AsyncClient, post: dict[str, Any]) -> dict[str, Any] | None:
    if not post.get("in_stock"):
        current = catalog.get_by_channel_message(post["message_id"])
        if current:
            catalog.update_item(
                current["id"],
                current["title"],
                current["category"],
                current["price"],
                current["description"],
                in_stock=False,
            )
        return None
    current = catalog.get_by_channel_message(post["message_id"])
    if current:
        catalog.update_item(
            current["id"],
            post["title"],
            post["category"],
            post["price"],
            description_for_catalog(post["title"], post["price"], post["size"], post["condition"]),
            size=post["size"],
            condition=post["condition"],
            in_stock=True,
        )
        current = catalog.get_item(current["id"]) or current
        return await refresh_item_photos(client, current, post)
    item = catalog.add_item(
        post["title"],
        post["category"],
        post["price"],
        description_for_catalog(post["title"], post["price"], post["size"], post["condition"]),
        size=post["size"],
        condition=post["condition"],
        channel_message_id=post["message_id"],
        source="channel",
    )
    return await refresh_item_photos(client, item, post)


async def sync_once() -> dict[str, int]:
    catalog.ensure_ready()
    headers = {"User-Agent": "Mozilla/5.0"}
    async with httpx.AsyncClient(headers=headers, follow_redirects=True, timeout=30) as client:
        posts = await fetch_public_posts(client)
        keep: set[int] = set()
        added = 0
        for post in posts:
            before = catalog.get_by_channel_message(post["message_id"])
            item = await upsert_channel_item(client, post)
            if item:
                keep.add(post["message_id"])
                if before is None:
                    added += 1
        hidden = catalog.mark_missing(keep)
    log.info("Канал @%s: в каталоге %s, новых %s, скрыто %s", settings.channel_username, len(keep), added, hidden)
    return {"stock": len(keep), "added": added, "hidden": hidden}


async def poll() -> None:
    while True:
        try:
            await sync_once()
        except Exception:
            log.exception("Синхронизация канала не удалась")
        await asyncio.sleep(settings.channel_sync_sec)


def _price_label(price: int | None) -> str:
    if not price:
        return "цена не указана"
    return f"{price:,}".replace(",", ".") + "₽"


def _html(text: str) -> str:
    return (
        (text or "")
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
    )


def quantity_label(quantity: int | None) -> str:
    count = int(quantity or 0)
    if count < 2:
        return ""
    return f"{count} шт. в наличии"


def description_for_catalog(
    title: str,
    price: int | None,
    size: str = "",
    condition: str = "",
    extra: str = "",
    quantity: int = 0,
) -> str:
    cond = ""
    if condition:
        cond = condition if "/" in condition else f"{condition}/10"
    stock_line = quantity_label(quantity) or "В наличии"
    lines = [
        title,
        stock_line,
        f"{price}₽" if price else "цена не указана",
        "Описание товара",
    ]
    extra_text = (extra or "").strip()
    if extra_text and extra_text != title:
        lines.append(extra_text)
    lines.append("• Оригинал")
    if cond:
        lines.append(f"• Состояние: {cond}")
    if size:
        lines.append(f"• Размер: {size}")
    lines.append(f"• Цена: {_price_label(price)}")
    lines.append(f"Связь/покупка: @{settings.seller_username}")
    return "\n".join(lines)


def caption_for_post(
    title: str,
    price: int | None,
    size: str = "",
    condition: str = "",
    description: str = "",
    html: bool = False,
    quantity: int = 0,
    item_id: int | None = None,
) -> str:
    stock_bot = "catalog_broke_bot"
    reviews = (settings.reviews_url or "https://t.me/otzivybroke").strip()
    title_text = _html(title) if html else title
    cond = ""
    if condition:
        cond = condition if "/" in condition else f"{condition}/10"
        if html:
            cond = _html(cond)
    size_text = _html(size) if html else size
    seller = _html(settings.seller_username) if html else settings.seller_username
    stock_link = (
        f'<a href="https://t.me/{stock_bot}">Актуальное наличие</a>'
        if html
        else "Актуальное наличие"
    )
    reviews_link = (
        f'<a href="{_html(reviews)}">Отзывы ✅</a>' if html else "Отзывы ✅"
    )
    item_link = ""
    if item_id:
        base = (settings.webapp_url or "https://6j6sjkd977-png.github.io/broke-boys-catalog/").strip()
        if not base.endswith("/"):
            base += "/"
        item_url = f"{base}?item={int(item_id)}"
        item_link = (
            f'<a href="{_html(item_url)}">Открыть вещь</a>' if html else "Открыть вещь"
        )
    lines = [title_text]
    qty = quantity_label(quantity)
    if qty:
        lines.append(_html(qty) if html else qty)
    lines.append("")
    lines.append("• Оригинал")
    if cond:
        lines.append(f"• Состояние: {cond}")
    if size_text:
        lines.append(f"• Размер: {size_text}")
    lines.append(f"• Цена: {_price_label(price)}")
    lines.extend(
        [
            "",
            "Личная встреча город СПб / предоплата",
            "",
            f"Покупка/вопросы: @{seller}",
            "",
            "#наличие",
            "",
            stock_link,
            *([item_link] if item_link else []),
            reviews_link,
        ]
    )
    text = "\n".join(lines).strip()
    return f"<b>{text}</b>" if html else text
