import os
import sqlite3
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from heartheartart_timeline.catalog import ArtworkCatalog
from heartheartart_timeline.settings import setting
from heartheartart_timeline.storage.local import LocalStorage


class MigrationTests(unittest.TestCase):
    def test_legacy_review_survives_reopening(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            db = sqlite3.connect(root / "catalog.sqlite3")
            db.execute(
                "CREATE TABLE images(id PRIMARY KEY, platform, key UNIQUE, risk, "
                "created, size, sha, decision, message UNIQUE, reviewer, mirrored)"
            )
            db.execute(
                "INSERT INTO images VALUES ('x:a','x','a.png','low','2026',"
                "12,'hash','waiting',42,NULL,1)"
            )
            db.commit()
            db.close()
            store = ArtworkCatalog(root, LocalStorage(root))
            self.assertTrue(store.record_decision(42, 7, True))
            reopened = ArtworkCatalog(root, LocalStorage(root))
            row = reopened.published_artworks(1, 0)[0]
            self.assertEqual(row["reviewer_discord_id"], 7)
            self.assertEqual(row["storage_key"], "a.png")
            self.assertEqual(row["is_mirrored"], 1)

    @patch.dict(os.environ, {"S3_BUCKET": "old"}, clear=True)
    def test_setting_precedence(self):
        self.assertEqual(setting("STORAGE_BUCKET"), "old")
        os.environ["HHA_STORAGE_BUCKET"] = "new"
        self.assertEqual(setting("STORAGE_BUCKET"), "new")
