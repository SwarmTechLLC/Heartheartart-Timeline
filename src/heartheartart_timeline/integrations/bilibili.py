from .site import Site, navigate, search_url


SITE = Site(
    "Bilibili",
    "https://t.bilibili.com/",
    navigate("https://passport.bilibili.com/login"),
    search_url("https://search.bilibili.com/all?keyword={}"),
    next_page='button:visible:text-is("下一页"):not([disabled]):not(.disabled)',
)
