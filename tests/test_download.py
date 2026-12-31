import json
import unittest
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import Mock, patch

from patchright.sync_api import sync_playwright
from PIL import Image

from heartheartart_timeline.download import download
from heartheartart_timeline.integrations.x import SITE
from heartheartart_timeline.review import review


class DownloadTests(unittest.TestCase):
    def test_visible_images_only(self):
        html = (
            '<main><img src="/a"><img src="/copy"><img src="/logo">'
            '<img hidden src="/hidden"><img width="24" src="/tiny">'
            '<div style="height:1200px"></div><img alt="NSFW" src="/b">'
            '<script src="/script"></script></main>'
        )

        def serve(route):
            if route.request.resource_type == "document":
                return route.fulfill(content_type="text/html", body=html)
            if route.request.resource_type != "image":
                return route.fulfill(body="")
            buf = BytesIO()
            img = Image.linear_gradient("L").convert("RGB")
            if route.request.url.endswith("/b"):
                img = img.rotate(90)
            img.save(buf, "PNG")
            route.fulfill(body=buf.getvalue(), content_type="image/png")

        with TemporaryDirectory() as tmp, sync_playwright() as runtime:
            browser = runtime.chromium.launch(channel="chrome", headless=True)
            page = browser.new_page()
            page.route("**/*", serve)
            reviewer = Mock(return_value="nsfw")
            counts = download(SITE, page, "test", Path(tmp), reviewer)
            self.assertEqual(dict(counts), {"unflagged": 1, "duplicate": 1, "nsfw": 1})
            reviewer.assert_called_once()
            self.assertEqual(len(list(Path(tmp).rglob("*.png"))), 2)
            browser.close()

    @patch("heartheartart_timeline.review.urlopen")
    def test_gemini(self, send):
        image = Image.new("RGB", (600, 600))
        self.assertEqual(review(image, ""), "pending")
        send.assert_not_called()
        for answer, expected in [
            ("SAFE", "accepted"),
            ("NSFW", "nsfw"),
            ("?", "pending"),
            ("LOW", "low"),
            ("MEDIUM", "medium"),
        ]:
            result = {"finishReason": "STOP", "content": {"parts": [{"text": answer}]}}
            send.return_value.__enter__.return_value = BytesIO(
                json.dumps({"candidates": [result]}).encode()
            )
            self.assertEqual(review(image, "test"), expected)
        send.side_effect = TimeoutError()
        self.assertEqual(review(image, "test"), "pending")
