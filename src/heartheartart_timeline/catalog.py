import hashlib
import re
import sqlite3
from contextlib import closing, contextmanager
from datetime import UTC, datetime
from pathlib import Path

from .schema import migrate_schema
from .settings import artwork_root
from .storage import Storage, configured
from .storage.objects import ObjectStorage

VISIBLE = """moderation_status = 'approved' AND NOT EXISTS (
    SELECT 1 FROM removal_requests
    WHERE artwork_id = artworks.id AND status = 'approved'
)"""


class ArtworkCatalog:
    def __init__(self, root: Path, storage: Storage, mirror: bool = False):
        self.root = root
        legacy = root / "catalog.sqlite3"
        self.database = legacy if legacy.exists() else root / "heartheartart.sqlite3"
        self.storage = storage
        self.mirror = mirror
        root.mkdir(parents=True, exist_ok=True)
        with self.connect() as db:
            migrate_schema(db)
            db.execute("""CREATE TABLE IF NOT EXISTS artworks (
                id TEXT PRIMARY KEY, platform TEXT, storage_key TEXT UNIQUE, risk_level TEXT,
                created_at TEXT, size_bytes INTEGER, sha256 TEXT, moderation_status TEXT,
                discord_message_id INTEGER UNIQUE, reviewer_discord_id INTEGER, is_mirrored INTEGER DEFAULT 0
            )""")

    @contextmanager
    def connect(self):
        with closing(sqlite3.connect(self.database, timeout=15)) as db, db:
            db.row_factory = sqlite3.Row
            yield db

    def sync_artworks(self):
        for path in self.root.glob("*/*/*.png"):
            platform, risk_level, filename = path.relative_to(self.root).parts
            if risk_level not in {
                "unflagged",
                "accepted",
                "low",
                "medium",
                "pending",
                "nsfw",
            }:
                continue
            if not re.fullmatch("[a-z]+", platform) or not re.fullmatch(
                r"[a-f0-9]{64}\.png", filename
            ):
                continue
            artwork_id = f"{platform}:{path.stem}"
            storage_key = path.relative_to(self.root).as_posix()
            with self.connect() as db:
                row = db.execute(
                    "SELECT * FROM artworks WHERE id=?", (artwork_id,)
                ).fetchone()
            if (
                row
                and row["storage_key"] == storage_key
                and (not self.mirror or row["is_mirrored"])
            ):
                continue
            data = path.read_bytes()
            if self.mirror:
                self.storage.put(storage_key, data)
            created_at = datetime.fromtimestamp(path.stat().st_mtime, UTC).isoformat()
            moderation_status = {
                "accepted": "approved",
                "unflagged": "approved",
                "low": "waiting",
                "medium": "waiting",
            }.get(risk_level, "blocked")
            with self.connect() as db:
                db.execute(
                    """INSERT INTO artworks
                    (id,platform,storage_key,risk_level,created_at,size_bytes,sha256,moderation_status,is_mirrored)
                    VALUES (?,?,?,?,?,?,?,?,?)
                    ON CONFLICT(id) DO UPDATE SET storage_key=excluded.storage_key, risk_level=excluded.risk_level,
                    is_mirrored=excluded.is_mirrored, moderation_status=CASE WHEN artworks.risk_level='pending'
                    THEN excluded.moderation_status ELSE artworks.moderation_status END""",
                    (
                        artwork_id,
                        platform,
                        storage_key,
                        risk_level,
                        created_at,
                        len(data),
                        hashlib.sha256(data).hexdigest(),
                        moderation_status,
                        self.mirror,
                    ),
                )

    def open_message_ids(self) -> set[int]:
        with self.connect() as db:
            rows = db.execute("""SELECT discord_message_id FROM artworks
                WHERE moderation_status='waiting' AND discord_message_id IS NOT NULL
                UNION SELECT discord_message_id FROM removal_requests
                WHERE status='waiting' AND discord_message_id IS NOT NULL""")
            return {row[0] for row in rows}

    def pending_reviews(self):
        with self.connect() as db:
            return db.execute("""SELECT * FROM artworks WHERE moderation_status='waiting'
                AND discord_message_id IS NULL ORDER BY created_at LIMIT 20""").fetchall()

    def record_dispatch(self, artwork_id: str, discord_message_id: int):
        with self.connect() as db:
            db.execute(
                "UPDATE artworks SET discord_message_id=? WHERE id=? AND discord_message_id IS NULL",
                (discord_message_id, artwork_id),
            )

    def record_decision(
        self, discord_message_id: int, reviewer_discord_id: int, approve: bool
    ) -> bool:
        with self.connect() as db:
            return bool(
                db.execute(
                    """UPDATE artworks SET moderation_status=?, reviewer_discord_id=?
                WHERE discord_message_id=? AND moderation_status='waiting'""",
                    (
                        "approved" if approve else "rejected",
                        reviewer_discord_id,
                        discord_message_id,
                    ),
                ).rowcount
            )

    def pending_removals(self):
        with self.connect() as db:
            return db.execute("""SELECT * FROM removal_requests
                WHERE status='waiting' AND discord_message_id IS NULL
                ORDER BY created_at LIMIT 20""").fetchall()

    def dispatch_removal(self, request_id: str, message_id: int):
        with self.connect() as db:
            db.execute(
                """UPDATE removal_requests SET discord_message_id=?
                   WHERE id=? AND discord_message_id IS NULL""",
                (message_id, request_id),
            )

    def decide_removal(self, message_id: int, reviewer_id: int, approve: bool):
        with self.connect() as db:
            return db.execute(
                """UPDATE removal_requests SET status=?, reviewer_discord_id=?, decided_at=?
                   WHERE discord_message_id=? AND status='waiting'
                   RETURNING id, artwork_id""",
                (
                    "approved" if approve else "rejected",
                    reviewer_id,
                    datetime.now(UTC).isoformat(),
                    message_id,
                ),
            ).fetchone()

    def published_artworks(
        self, limit: int, offset: int, artwork_id: str | None = None
    ):
        with self.connect() as db:
            return db.execute(
                f"""SELECT * FROM artworks WHERE {VISIBLE}
                AND (? IS NULL OR id=?) ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?""",
                (artwork_id, artwork_id, limit, offset),
            ).fetchall()


def open_catalog() -> ArtworkCatalog:
    root = artwork_root()
    storage = configured(root)
    return ArtworkCatalog(root, storage, isinstance(storage, ObjectStorage))


if __name__ == "__main__":
    open_catalog().sync_artworks()
