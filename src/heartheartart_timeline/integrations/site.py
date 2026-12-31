from collections.abc import Callable
from dataclasses import dataclass
from urllib.parse import quote

from patchright.sync_api import Page


@dataclass(frozen=True)
class Site:
    name: str
    url: str
    login: Callable[[Page], None]
    search: Callable[[Page, str], None]
    results_root: str = ""
    next_page: str = 'a[rel="next"]:visible'

    def open(self, page: Page) -> None:
        page.goto(self.url, wait_until="domcontentloaded")


def navigate(url: str) -> Callable[[Page], None]:
    def visit(page: Page) -> None:
        page.goto(url, wait_until="domcontentloaded")

    return visit


def search_url(template: str) -> Callable[[Page, str], None]:
    def search(page: Page, query: str) -> None:
        navigate(template.format(quote(query, safe="")))(page)

    return search
