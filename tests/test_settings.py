import os
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from heartheartart_timeline.catalog import open_catalog
from heartheartart_timeline.settings import required_setting
from heartheartart_timeline.storage.local import LocalStorage


@patch.dict(os.environ, {}, clear=True)
class SettingsTests(unittest.TestCase):
    def test_discord_token_precedence(self):
        with self.assertRaisesRegex(SystemExit, "Set DISCORD_BOT_TOKEN"):
            required_setting("DISCORD_BOT_TOKEN")
        os.environ["HHA_DISCORD_BOT_TOKEN"] = "old"
        self.assertEqual(required_setting("DISCORD_BOT_TOKEN"), "old")
        os.environ["DISCORD_BOT_TOKEN"] = "new"
        self.assertEqual(required_setting("DISCORD_BOT_TOKEN"), "new")

    @patch("boto3.client")
    def test_storage_selection(self, client):
        os.environ.update(
            STORAGE_BACKEND="local",
            R2_BUCKET_NAME="bucket",
            R2_ENDPOINT_URL="https://r2.example.org",
            R2_ACCESS_KEY_ID="access",
            R2_SECRET_ACCESS_KEY="secret",
        )
        with (
            TemporaryDirectory() as tmp,
            patch(
                "heartheartart_timeline.catalog.artwork_root", return_value=Path(tmp)
            ),
        ):
            local = open_catalog()
            self.assertIsInstance(local.storage, LocalStorage)
            self.assertFalse(local.mirror)
            client.assert_not_called()
            os.environ["STORAGE_BACKEND"] = "r2"
            remote = open_catalog()
            self.assertTrue(remote.mirror)
            self.assertEqual(remote.storage.bucket, "bucket")
            client.assert_called_once_with(
                "s3",
                endpoint_url="https://r2.example.org",
                region_name="auto",
                aws_access_key_id="access",
                aws_secret_access_key="secret",
            )

    def test_invalid_storage_fails_before_connecting(self):
        for backend in ("typo", "r2"):
            with self.subTest(backend=backend), self.assertRaises(ValueError):
                os.environ["STORAGE_BACKEND"] = backend
                open_catalog()
