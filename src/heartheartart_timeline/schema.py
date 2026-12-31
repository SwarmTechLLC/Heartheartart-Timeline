import sqlite3


def migrate_schema(db: sqlite3.Connection) -> None:
    db.execute("BEGIN IMMEDIATE")
    if not db.execute(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='images'"
    ).fetchone():
        return
    db.execute("ALTER TABLE images RENAME TO artworks")
    db.execute("ALTER TABLE artworks RENAME COLUMN key TO storage_key")
    db.execute("ALTER TABLE artworks RENAME COLUMN risk TO risk_level")
    db.execute("ALTER TABLE artworks RENAME COLUMN created TO created_at")
    db.execute("ALTER TABLE artworks RENAME COLUMN size TO size_bytes")
    db.execute("ALTER TABLE artworks RENAME COLUMN sha TO sha256")
    db.execute("ALTER TABLE artworks RENAME COLUMN decision TO moderation_status")
    db.execute("ALTER TABLE artworks RENAME COLUMN message TO discord_message_id")
    db.execute("ALTER TABLE artworks RENAME COLUMN reviewer TO reviewer_discord_id")
    db.execute("ALTER TABLE artworks RENAME COLUMN mirrored TO is_mirrored")
