from .site import Site, navigate, search_url


SITE = Site(
    "VGen",
    "https://vgen.co/",
    navigate("https://vgen.co/login"),
    search_url("https://vgen.co/search?q={}"),
)
