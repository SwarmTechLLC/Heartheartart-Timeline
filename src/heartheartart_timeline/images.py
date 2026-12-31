import hashlib
from collections.abc import Callable
from io import BytesIO
from pathlib import Path

from PIL import Image

from .review import needs_review
from .storage.local import LocalStorage


def save_image(
    data: bytes, label: str, folder: Path, review: Callable[[Image.Image], str]
) -> str:
    if len(data) > 25_000_000:
        return "filtered"
    try:
        with Image.open(
            BytesIO(data), formats=["PNG", "JPEG", "WEBP", "GIF", "AVIF"]
        ) as source:
            w, h = source.size
            if min(w, h) < 160 or max(w, h) > 5 * min(w, h) or w * h > 32_000_000:
                return "filtered"
            image = source.convert("RGBA")
            if (
                image.getbbox() is None
                or len(set(image.resize((16, 16)).get_flattened_data())) < 4
            ):
                return "filtered"
    except (OSError, ValueError, Image.DecompressionBombError):
        return "filtered"
    digest = hashlib.sha256(str(image.size).encode() + image.tobytes()).hexdigest()
    pending = folder / "pending" / f"{digest}.png"
    if pending.exists():
        status = review(image)
        if status != "pending":
            (folder / status).mkdir(parents=True, exist_ok=True)
            pending.rename(folder / status / pending.name)
        return status
    if any(folder.glob(f"*/{digest}.png")):
        return "duplicate"
    status = review(image) if needs_review(image, label) else "unflagged"
    buffer = BytesIO()
    image.save(buffer, "PNG")
    LocalStorage(folder).put(f"{status}/{digest}.png", buffer.getvalue())
    return status
