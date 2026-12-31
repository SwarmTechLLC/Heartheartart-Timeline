import os
from pathlib import Path


def setting(name: str) -> str:
    legacy = name.replace("STORAGE_", "S3_")
    return os.getenv(f"HHA_{name}", os.getenv(legacy, ""))


def required_setting(name: str) -> str:
    value = setting(name)
    if not value:
        raise SystemExit(f"Set HHA_{name} before starting the bot.")
    return value


def artwork_root() -> Path:
    legacy = Path("downloads")
    return legacy if legacy.is_dir() else Path("data/artworks")


def browser_profile() -> Path:
    legacy = Path.cwd() / ".profile"
    return legacy if legacy.is_dir() else Path.cwd() / "data/browser-profile"
