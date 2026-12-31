import base64
from collections import Counter
from collections.abc import Callable
from pathlib import Path

from patchright.sync_api import Error, Page, Response
from PIL import Image

from .images import save_image
from .integrations.site import Site

SCAN = """selector => {
    const root = selector ? document.querySelector(selector)
                         : document.querySelector('main, [role=main]') || document.body;
    if (!root) return [];
    const results = [];
    for (const img of root.querySelectorAll('img')) {
        const box = img.getBoundingClientRect();
        if (!img.complete || img.naturalWidth < 160 || img.naturalHeight < 160 ||
            Math.min(box.width, box.height) < 75 || box.bottom <= 0 ||
            box.top >= innerHeight || box.right <= 0 || box.left >= innerWidth ||
            !img.checkVisibility({opacityProperty:true,visibilityProperty:true}) ||
            img.closest('nav,header,footer,aside,[role=banner],[aria-hidden=true]')) continue;
        const src = img.currentSrc;
        const label = [img.alt, img.title, img.className, img.parentElement.className,
                       src.startsWith('data:') ? '' : src.split('?')[0]].join(' ');
        if (/avatar|emoji|favicon|profile_images|logo|sprite|placeholder|badge|icon-|advertisement/i.test(label)) continue;
        results.push([src, label + ' ' + (img.closest('article,figure')?.innerText || '')]);
    }
    return results;
}"""

ADVANCE = """selector => {
    const root = selector ? document.querySelector(selector) : document;
    if (!root) return false;
    const area = selector ? root.querySelector('[class*="scroller"]') : document.scrollingElement;
    if (area && area.scrollTop + area.clientHeight < area.scrollHeight - 2) {
        area.scrollBy(0, area.clientHeight * .8);
        return true;
    }
    return false;
}"""


def download(
    site: Site,
    page: Page,
    query: str,
    folder: Path,
    reviewer: Callable[[Image.Image], str],
) -> Counter:
    responses: dict[str, Response] = {}
    seen = set()
    visited = set()
    counts = Counter()

    def capture(response: Response) -> None:
        if response.request.resource_type == "image" and response.ok:
            responses[response.url] = response
            if response.request.redirected_from:
                responses[response.request.redirected_from.url] = response

    page.on("response", capture)
    try:
        site.search(page, query)
        idle = 0
        for _ in range(500):
            page.wait_for_timeout(1000 if idle else 450)
            before = len(seen)
            for url, label in page.evaluate(SCAN, site.results_root):
                if url in seen:
                    continue
                try:
                    if url.startswith("data:image/") and ";base64," in url:
                        data = base64.b64decode(url.split(",", 1)[1], validate=True)
                    elif url in responses:
                        data = responses[url].body()
                    else:
                        counts["unavailable"] += 1
                        seen.add(url)
                        continue
                    counts[save_image(data, label, folder, reviewer)] += 1
                except (Error, ValueError):
                    counts["failed"] += 1
                seen.add(url)
            if page.evaluate(ADVANCE, site.results_root) or len(seen) > before:
                idle = 0
                continue
            idle += 1
            if idle >= 5:
                next_page = page.locator(site.next_page).first
                if not next_page.count():
                    break
                marker = (page.url, len(seen))
                if marker in visited:
                    break
                visited.add(marker)
                next_page.click(timeout=5000)
                if not site.results_root:
                    page.evaluate("window.scrollTo(0, 0)")
                idle = 0
        else:
            counts["scan_limit"] += 1
    finally:
        page.remove_listener("response", capture)
    return counts
