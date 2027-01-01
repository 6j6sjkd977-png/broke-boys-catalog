from __future__ import annotations

import json
import shutil
from pathlib import Path
from urllib.parse import urlsplit

from app import catalog
from app.config import settings

WEB_DIR = Path(__file__).resolve().parent / "webapp"
DIST_DIR = Path("dist")


def _photo_name(url: str) -> str:
    path = urlsplit(url or "").path
    return Path(path).name


def _rewrite_item(item: dict) -> dict:
    rewritten = dict(item)
    for key in ("photo", "thumb"):
        name = _photo_name(str(item.get(key) or ""))
        rewritten[key] = f"photos/{name}" if name else ""
    for key in ("photos", "thumbs"):
        names = [_photo_name(str(url)) for url in item.get(key) or []]
        rewritten[key] = [f"photos/{name}" for name in names if name]
    return rewritten


def _stats_url() -> str:
    path = Path(__file__).resolve().parent / "stats_public_url.txt"
    if not path.is_file():
        return ""
    return path.read_text(encoding="utf-8").strip().rstrip("/")


def export_static(dist: Path = DIST_DIR) -> Path:
    catalog.ensure_ready()
    if dist.exists():
        shutil.rmtree(dist)
    photos_dir = dist / "photos"
    photos_dir.mkdir(parents=True)

    items = [_rewrite_item(item) for item in catalog.list_items(stock_only=False)]
    stock_count = sum(1 for item in items if item.get("in_stock"))
    needed: set[str] = set()
    for item in items:
        for key in ("photo", "thumb"):
            name = Path(str(item.get(key) or "")).name
            if name:
                needed.add(name)
        for key in ("photos", "thumbs"):
            for url in item.get(key) or []:
                name = Path(str(url)).name
                if name:
                    needed.add(name)

    for name in sorted(needed):
        src = catalog.PHOTO_DIR / name
        if src.is_file():
            shutil.copy2(src, photos_dir / name)

    payload = {
        "meta": {
            "title": settings.shop_name,
            "categories": catalog.categories(),
            "total": stock_count,
            "can_edit": False,
            "seller": settings.seller_username,
            "channel": settings.channel_username,
            "reviews": settings.reviews_url or "https://t.me/otzivybroke",
            "owner_id": settings.telegram_chat_id or "7900189629",
            "stats_url": _stats_url(),
        },
        "items": items,
    }
    (dist / "catalog.json").write_text(
        json.dumps(payload, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    html = (WEB_DIR / "index.html").read_text(encoding="utf-8")
    html = html.replace('href="/static/styles.css', 'href="styles.css')
    html = html.replace('src="/static/app.js', 'src="app.js')
    (dist / "index.html").write_text(html, encoding="utf-8")
    shutil.copy2(WEB_DIR / "styles.css", dist / "styles.css")
    shutil.copy2(WEB_DIR / "app.js", dist / "app.js")
    (dist / ".nojekyll").write_text("", encoding="utf-8")
    (dist / "README.md").write_text(
        "---\n"
        "title: Broke Boys Club\n"
        "emoji: 🧢\n"
        "colorFrom: green\n"
        "colorTo: gray\n"
        "sdk: static\n"
        "pinned: false\n"
        "---\n\n"
        "Каталог вещей Broke Boys Club.\n",
        encoding="utf-8",
    )
    return dist


def main() -> None:
    path = export_static()
    print(path.resolve())


if __name__ == "__main__":
    main()
