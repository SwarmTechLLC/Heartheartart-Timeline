from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from patchright.sync_api import BrowserContext, sync_playwright


@contextmanager
def chrome_session(profile: Path) -> Iterator[BrowserContext]:
    with sync_playwright() as runtime:
        context = runtime.chromium.launch_persistent_context(
            user_data_dir=str(profile),
            channel="chrome",
            headless=False,
            no_viewport=True,
        )
        try:
            yield context
        finally:
            context.close()
