import os
import unittest
from tempfile import TemporaryDirectory
from unittest.mock import patch
from urllib.parse import unquote, urlsplit

from patchright.sync_api import sync_playwright

from heartheartart_timeline.bootstrap import open_services, run_command


class ServiceTests(unittest.TestCase):
    @patch.dict(os.environ, HHA_X_USERNAME="", HHA_X_PASSWORD="")
    def test_login_and_search(self):
        html = """
        <button hidden>Sign in</button>
        <button onclick="document.title='OAuth'">Sign in</button>
        <div class="searchBar"><div contenteditable="true"
          onkeydown="if(event.key==='Enter'){event.preventDefault();document.title=this.textContent}">
        </div></div>
        """
        with sync_playwright() as runtime:
            browser = runtime.chromium.launch(channel="chrome", headless=True)
            context = browser.new_context()
            context.route(
                "**/*", lambda r: r.fulfill(content_type="text/html", body=html)
            )
            tabs = open_services(context)
            run_command(tabs, "login all")
            self.assertEqual(tabs["skeb"][1].title(), "OAuth")
            for name in ("pixiv", "discord", "vgen", "bilibili", "x"):
                self.assertIn("/login", tabs[name][1].url)
            run_command(tabs, "home discord")
            query = "猫 & art/#?"
            run_command(tabs, f"search all {query}")
            self.assertEqual(tabs["discord"][1].title(), query)
            for name in ("pixiv", "skeb", "vgen", "bilibili", "x"):
                url = tabs[name][1].url
                self.assertIn(query, unquote(url))
                self.assertFalse(urlsplit(url).fragment)
            with self.assertRaises(ValueError):
                run_command(tabs, "search x")
            browser.close()

    @patch.dict(os.environ, HHA_X_USERNAME="", HHA_X_PASSWORD="")
    def test_tabs_share_persistent_profile(self):
        hosts = {
            "x.com",
            "www.pixiv.net",
            "skeb.jp",
            "vgen.co",
            "discord.com",
            "t.bilibili.com",
        }
        with TemporaryDirectory() as profile, sync_playwright() as runtime:
            for visit in range(2):
                context = runtime.chromium.launch_persistent_context(
                    profile, channel="chrome", headless=True
                )
                try:
                    context.route(
                        "**/*",
                        lambda route: route.fulfill(
                            content_type="text/html", body="<title>Offline</title>"
                        ),
                    )
                    open_services(context)
                    self.assertEqual(len(context.pages), len(hosts))
                    self.assertEqual(
                        {urlsplit(p.url).hostname for p in context.pages}, hosts
                    )
                    for page in context.pages:
                        if visit == 0:
                            page.evaluate("localStorage.setItem('test', location.host)")
                        else:
                            self.assertEqual(
                                page.evaluate("localStorage.getItem('test')"),
                                urlsplit(page.url).hostname,
                            )
                finally:
                    context.close()
