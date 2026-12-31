from urllib.parse import urlsplit

from patchright.sync_api import Page

from .site import Site, navigate


def search(page: Page, query: str) -> None:
    url = urlsplit(page.url)
    if url.hostname != "discord.com" or not url.path.startswith("/channels/"):
        raise RuntimeError("Sign in and select a server or DM first.")
    field = page.locator('[class*="searchBar"] [contenteditable="true"]:visible').first
    if not field.count():
        raise RuntimeError("Select a server or DM with a visible search bar.")
    field.click()
    field.press("ControlOrMeta+a")
    page.keyboard.insert_text(query)
    field.press("Enter")


SITE = Site(
    "Discord",
    "https://discord.com/channels/@me",
    navigate("https://discord.com/login"),
    search,
    results_root='[class*="searchResultsWrap"]',
    next_page='[class*="searchResultsWrap"] [aria-label="Next"]:visible:not([disabled])',
)
