from __future__ import annotations

import asyncio
import logging

from app import channel
from app.export_static import export_static

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("avito-manager")


async def refresh() -> None:
    try:
        result = await channel.sync_once()
        log.info("Канал обновлён: %s", result)
    except Exception:
        log.exception("Синхронизация канала не удалась, выгружаю текущий каталог")
    path = export_static()
    log.info("Статический каталог готов: %s", path)


def main() -> None:
    asyncio.run(refresh())


if __name__ == "__main__":
    main()
