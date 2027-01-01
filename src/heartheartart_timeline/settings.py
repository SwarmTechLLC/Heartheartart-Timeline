import os
from pathlib import Path

_ENV_NAMES = {
    "DISCORD_BOT_TOKEN": "DISCORD_BOT_TOKEN",
    "STORAGE_BACKEND": "STORAGE_BACKEND",
    "STORAGE_BUCKET": "R2_BUCKET_NAME",
    "STORAGE_ENDPOINT_URL": "R2_ENDPOINT_URL",
}


def setting(name: str) -> str:
    legacy = name.replace("STORAGE_", "S3_")
    fallback = os.getenv(f"HHA_{name}", os.getenv(legacy, ""))
    return os.getenv(_ENV_NAMES[name], fallback) if name in _ENV_NAMES else fallback


def required_setting(name: str) -> str:
    value = setting(name)
    if not value:
        key = _ENV_NAMES.get(name, f"HHA_{name}")
        raise SystemExit(f"Set {key} before starting the bot.")
    return value


def artwork_root() -> Path:
    legacy = Path("downloads")
    return legacy if legacy.is_dir() else Path("data/artworks")


def browser_profile() -> Path:
    legacy = Path.cwd() / ".profile"
    return legacy if legacy.is_dir() else Path.cwd() / "data/browser-profile"
