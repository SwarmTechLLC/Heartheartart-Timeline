import re

from patchright.sync_api import Page

from .site import Site, navigate, search_url

HOME = "https://skeb.jp/"


def login(page: Page) -> None:
    navigate(HOME)(page)
    page.get_by_text(re.compile(r"^(Sign in|ログイン)$", re.I)).filter(
        visible=True
    ).first.click(timeout=20_000)


SITE = Site("Skeb", HOME, login, search_url("https://skeb.jp/search?q={}&t=works"))
