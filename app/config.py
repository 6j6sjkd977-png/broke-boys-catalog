from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    avito_client_id: str = ""
    avito_client_secret: str = ""
    telegram_bot_token: str = ""
    telegram_chat_id: str = ""
    shop_bot_token: str = ""
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"
    poll_interval_sec: int = 8
    log_level: str = "INFO"
    vinted_enabled: bool = True
    vinted_below_market_pct: float = 20
    vinted_poll_interval_sec: int = 30
    vinted_max_alerts: int = 40
    vinted_min_sample: int = 8
    webapp_port: int = 8080
    webapp_url: str = ""
    shop_name: str = "Broke Boys Club"
    channel_username: str = "br0ke_shop"
    channel_id: str = "-1003047601848"
    stock_hashtag: str = "ВНАЛИЧИИ"
    seller_username: str = "workstyle_95"
    reviews_url: str = "https://t.me/otzivybroke"
    channel_sync_sec: int = 45


settings = Settings()
