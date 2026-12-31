from functools import partial


from patchright.sync_api import BrowserContext, Error as BrowserError, Page

from .settings import artwork_root, browser_profile, setting
from .app import open_timeline, parse_command
from .browser import chrome_session
from .catalog import open_catalog
from .download import download
from .review import review
from .integrations.site import Site
from .integrations.sites import SITES
from .integrations.x import SITE as X, XSession

HELP = (
    "login SITE | home SITE | search SITE QUERY | download SITE QUERY | Enter to quit"
)
Tabs = dict[str, tuple[Site, Page]]


def open_services(context: BrowserContext) -> Tabs:
    tabs: Tabs = {}
    x_page = context.pages[0] if context.pages else context.new_page()
    username = setting("X_USERNAME")
    password = setting("X_PASSWORD")
    for site in SITES:
        page = x_page if site is X else context.new_page()
        tabs[site.name.lower()] = (site, page)
        try:
            if site is X and username and password:
                open_timeline(XSession(page), username, password)
            else:
                site.open(page)
        except (BrowserError, RuntimeError) as error:
            print(f"{site.name}: {error}")
    return tabs


def run_command(tabs: Tabs, line: str) -> None:
    action, target, query = parse_command(line)
    if target != "all" and target not in tabs:
        raise ValueError(f"Unknown site {target}")
    for name, (site, page) in tabs.items():
        if target not in ("all", name):
            continue
        try:
            page.bring_to_front()
            if action == "search":
                site.search(page, query)
            elif action == "download":
                reviewer = partial(review, key=setting("GEMINI_API_KEY"))
                counts = download(site, page, query, artwork_root() / name, reviewer)
                open_catalog().sync_artworks()
                print(f"{site.name}: {dict(counts) or 'No matching images found'}")
            elif action == "login":
                site.login(page)
            else:
                site.open(page)
        except (BrowserError, RuntimeError, OSError) as error:
            print(f"{site.name}: {error}")


def main() -> None:
    with chrome_session(browser_profile()) as context:
        tabs = open_services(context)
        print(HELP)
        print("SITE =", ", ".join(tabs), "or all")
        while True:
            try:
                line = input("> ").strip()
                if not line or line.lower() in {"exit", "quit"}:
                    break
                run_command(tabs, line)
            except ValueError as error:
                print(error, HELP)
            except EOFError:
                break
