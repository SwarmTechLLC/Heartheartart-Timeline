from .site import Site, navigate, search_url


SITE = Site(
    "Pixiv",
    "https://www.pixiv.net/bookmark_new_illust.php",
    navigate("https://accounts.pixiv.net/login"),
    search_url("https://www.pixiv.net/tags/{}/artworks"),
    next_page='a[rel="next"]:visible, a[aria-label="Next"]:visible, a[aria-label="次へ"]:visible',
)
