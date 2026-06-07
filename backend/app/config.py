from pathlib import Path

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    base_dir: Path = Path(__file__).resolve().parent.parent
    database_url: str = f"sqlite:///{Path(__file__).resolve().parent.parent / 'dev.db'}"
    secret_key: str = "change-this-secret-key-in-production"
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 480
    upload_dir: str = str(Path(__file__).resolve().parent.parent / "uploads")
    anthropic_api_key: str = ""
    redis_url: str = "redis://localhost:6379"

    class Config:
        env_file = ".env"


settings = Settings()
