from patchright.sync_api import Page, TimeoutError as BrowserTimeout

from .site import Site, navigate, search_url

HOME_URL = "https://x.com/home"
LOGIN_URL = "https://x.com/i/flow/login"
ACCOUNT = '[data-testid="SideNav_AccountSwitcher_Button"]'


class XSession:
    def __init__(self, page: Page):
        self.page = page

    def open_home(self) -> bool:
        self.page.goto(HOME_URL)
        try:
            self.page.wait_for_selector(ACCOUNT, timeout=10_000)
        except BrowserTimeout:
            return False
        return True

    def login(self, username: str, password: str) -> None:
        self.page.goto(LOGIN_URL)
        self._submit('input[autocomplete="username"]', username)
        self._submit('input[name="password"]', password)
        self.page.wait_for_selector(ACCOUNT, timeout=60_000)

    def _submit(self, selector: str, value: str) -> None:
        self.page.fill(selector, value, timeout=15_000)
        self.page.keyboard.press("Enter")


SITE = Site("X", HOME_URL, navigate(LOGIN_URL), search_url("https://x.com/search?q={}"))
