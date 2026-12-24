import asyncio
import html
import logging
import os
import re
import time
import unicodedata
from difflib import SequenceMatcher
from urllib.parse import quote, unquote_plus, urlparse

import httpx

MB_URL = "https://musicbrainz.org/ws/2"
DEEZER_URL = "https://api.deezer.com"
LASTFM_URL = "https://ws.audioscrobbler.com/2.0/"
LASTFM_KEY = os.environ.get("LASTFM_API_KEY")  # needs a last.fm pro account, without one every call fails with error 33

if not LASTFM_KEY:
    logging.getLogger("uvicorn.error").warning("LASTFM_API_KEY is not set, popularity and discover wont work")

# musicbrainz need a user agent so they know who we are
_client = httpx.AsyncClient(
    timeout = 10,
    headers = {"User-Agent":os.environ.get("MUSICBRAINZ_USER_AGENT", "Encore/0.1 (university project)")},
)

async def close() -> None:
    await _client.aclose()

#musicbrainz has a rate limit of 1 request per second, so we need to wait for our turn
_mb_lock = asyncio.Lock()
_mb_next = 0.0

MB_TRIES = 6
MB_PAUSE_SECONDS = 30
_mb_fails = 0
_mb_down_until = 0.0

class MusicbrainzDown(httpx.HTTPError):
    def __init__(self):
        super().__init__("musicbrainz is not reachable")

async def _mb_get(path: str, params: dict, gone=None) -> dict | None:
    global _mb_next, _mb_fails, _mb_down_until
    for _ in range(MB_TRIES):
        async with _mb_lock:
            if time.monotonic() < _mb_down_until:
                raise MusicbrainzDown
            wait = _mb_next - time.monotonic()
            if wait > 0:
                await asyncio.sleep(wait)
            if gone and await gone():
                raise Gone
            _mb_next = time.monotonic() + 1.1
            try:
                r = await _client.get(MB_URL + path, params={**params, "fmt":"json"})
            except httpx.TransportError:
                r = None
            if r is not None and r.status_code != 503:
                _mb_fails = 0
                break
            _mb_next = time.monotonic() + 1.1
            _mb_fails += 1
            if _mb_fails >= MB_TRIES:
                _mb_down_until = time.monotonic() + MB_PAUSE_SECONDS
    else:
        raise MusicbrainzDown
    if r.status_code in (400, 404):
        return None
    r.raise_for_status()
    return r.json()

class Gone(Exception):
    pass

_LUCENE_SPECIAL = set('+-&|!(){}[]^"~*?:\\/')

def _escape(q: str) -> str:
    return "".join("\\" + c if c in _LUCENE_SPECIAL else c for c in q)

def _year(value: str | None) -> int | None:
    return int(value[:4]) if value else None  # "1991" or "1991-05-12"

# the fields we get from search AND lookup
def _basic(a: dict) -> dict:
    life = a.get("life-span") or {}
    return {
        "mbid": a["id"],
        "name": a["name"],
        "type": a.get("type"),
        "country": a.get("country"),
        "disambiguation": a.get("disambiguation") or None,
        "begin_year": _year(life.get("begin")),
        "end_year": _year(life.get("end")),
        "ended": bool(life.get("ended")),
    }

async def search_artists(q: str, limit: int = 10, gone=None) -> list[dict]:
    data = await _mb_get("/artist", {"query": _escape(q), "limit": limit}, gone) or {}
    # score is how sure musicbrainz is, below 50 its mostly garbage
    return [_basic(a) for a in data.get("artists", []) if a.get("score", 0) >= 50]


# musicbrainz url -> our key, same names as ProfileLinks where possible
LINK_DOMAINS = {
    "open.spotify.com": "spotify",
    "music.apple.com": "appleMusic",
    "itunes.apple.com": "appleMusic",
    "rateyourmusic.com": "rateYourMusic",
    "last.fm": "lastFm",
    "soundcloud.com": "soundCloud",
    "bandcamp.com": "bandcamp",
    "albumoftheyear.org": "albumOfTheYear",
    "youtube.com": "youtube",
    "instagram.com": "instagram",
    "genius.com": "genius",
    "discogs.com": "discogs",
    "bandsintown.com": "bandsintown",
    "setlist.fm": "setlistFm",
    "wikidata.org": "wikidata",
}

def _links(relations: list[dict]) -> dict[str, str]:
    links: dict[str, str] = {}
    for rel in relations:
        if rel.get("ended") or "url" not in rel:  # ended = dead link
            continue
        url = rel["url"]["resource"]
        if rel["type"] == "official homepage":
            links.setdefault("homepage", url)
            continue
        host = (urlparse(url).hostname or "").removeprefix("www.")
        for domain, key in LINK_DOMAINS.items():
            if host == domain or host.endswith("." + domain):
                links.setdefault(key, url)   
                break
    return links

def _deezer_ids(relations: list[dict]) -> list[int]:
    ids = []
    for rel in relations:
        if m := re.search(r"deezer\.com/(?:\w+/)?artist/(\d+)", rel.get("url", {}).get("resource", "")):
            ids.append(int(m.group(1)))
    return ids

async def _deezer_get(path: str, params: dict | None = None) -> dict | None:
    r = await _client.get(DEEZER_URL + path, params=params)
    r.raise_for_status()
    data = r.json()
    if "error" in data:
        if data["error"].get("code") == 800:
            return None
        raise httpx.HTTPError(f"deezer error: {data['error'].get('message')}")
    return data

async def _deezer_artist(deezer_id: int) -> dict | None:
    return await _deezer_get(f"/artist/{deezer_id}")

# fallback when musicbrainz has no deezer link, only takes an exact name match so we dont grab a random photo
async def _deezer_by_name(name: str) -> dict | None:
    data = await _deezer_get("/search/artist", {"q": name, "limit": 5}) or {}
    hits = [a for a in data.get("data", []) if a["name"].lower() == name.lower()]
    return max(hits, key=lambda a: a.get("nb_fan", 0), default=None)

AUDIODB_URL = "https://www.theaudiodb.com/api/v1/json/"
AUDIODB_KEY = os.environ.get("AUDIODB_API_KEY") or "123"
AUDIODB_PHOTO_FIELDS = ["strArtistThumb", "strArtistFanart", "strArtistFanart2", "strArtistFanart3", "strArtistFanart4"]
_audiodb_lock = asyncio.Lock()
_audiodb_next = 0.0

async def _audiodb_photos(mbid: str) -> list[str] | None:
    global _audiodb_next
    async with _audiodb_lock:
        wait = _audiodb_next - time.monotonic()
        if wait > 0:
            await asyncio.sleep(wait)
        _audiodb_next = time.monotonic() + 2.1
        r = await _client.get(f"{AUDIODB_URL}{AUDIODB_KEY}/artist-mb.php", params={"i": mbid})
    if r.status_code != 200:
        return None
    artist = ((r.json() or {}).get("artists") or [None])[0]
    if not artist:
        return []
    return [f"{artist[f]}/medium" for f in AUDIODB_PHOTO_FIELDS if artist.get(f)]

def _raise_if_down(r: httpx.Response) -> None:
    if r.status_code == 429 or r.status_code >= 500:
        r.raise_for_status()

async def _wikipedia(links: dict[str, str]) -> dict | None:
    m = re.search(r"wikidata\.org/wiki/(Q\d+)", links.get("wikidata", ""))
    if not m:
        return None
    r = await _client.get(f"https://www.wikidata.org/wiki/Special:EntityData/{m.group(1)}.json")
    _raise_if_down(r)
    if r.status_code != 200:
        return None
    entity = next(iter(r.json().get("entities", {}).values()), {})
    title = entity.get("sitelinks", {}).get("enwiki", {}).get("title")
    if not title:
        return None
    r = await _client.get("https://en.wikipedia.org/api/rest_v1/page/summary/" + quote(title.replace(" ", "_"), safe=""))
    _raise_if_down(r)
    if r.status_code != 200:
        return None
    data = r.json()
    if data.get("type") != "standard" or not data.get("extract"):
        return None
    return {"bio": data["extract"].strip(), "url": data.get("content_urls", {}).get("desktop", {}).get("page")}

def _bio(lastfm: dict | None) -> str | None:
    summary = ((lastfm or {}).get("bio") or {}).get("summary") or ""
    text = re.sub(r"<a [^>]*>Read more on Last\.fm</a>\.?", "", summary)
    text = re.sub(r"<[^>]+>", "", text)
    text = re.sub(r"\s+", " ", html.unescape(text)).strip()
    return text or None
def plain_name(name: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFKD", name).casefold() if c.isalnum())

def is_close(q: str, name: str) -> bool:
    q, name = plain_name(q), plain_name(name)
    return q in name or SequenceMatcher(None, q, name).ratio() >= 0.8

DEEZER_SEARCH_CACHE_SECONDS = 3600
_deezer_searches: dict[str, tuple[float, list[dict]]] = {}

async def search_deezer(q: str) -> list[dict]:
    key = q.lower()
    cached = _deezer_searches.get(key)
    if cached and time.monotonic() - cached[0] < DEEZER_SEARCH_CACHE_SECONDS:
        return cached[1]

    data = await _deezer_get("/search/artist", {"q": q, "limit": 25}) or {}
    hits = []
    for i, a in enumerate(data.get("data", [])):
        if i == 0 or is_close(q, a["name"]):
            hits.append({"deezer_id": a["id"], "name": a["name"], "image": _images(a).get("medium")})

    if len(_deezer_searches) >= 500:
        _deezer_searches.clear()
    _deezer_searches[key] = (time.monotonic(), hits)
    return hits

async def deezer_artist(deezer_id: int) -> dict | None:
    deezer = await _deezer_artist(deezer_id)
    if deezer is None:
        return None
    return {
        "name": deezer["name"],
        "deezer_id": deezer["id"],
        "images": _images(deezer),
        "links": {"deezer": deezer["link"]},
        "album_count": deezer.get("nb_album"),
    }

async def find_on_musicbrainz(deezer_id: int, name: str) -> dict | None:
    page = await _mb_get("/url", {"resource": f"https://www.deezer.com/artist/{deezer_id}", "inc": "artist-rels"}) or {}
    linked = [_basic(rel["artist"]) for rel in page.get("relations", []) if "artist" in rel]
    found = linked or await search_artists(name, 5)
    artist = next((a for a in found if plain_name(a["name"]) == plain_name(name)), None)
    if artist is None and linked:
        artist = linked[0]
    return artist

def _images(deezer: dict | None) -> dict:
    # if deezer has no photo the url has an empty hash like /images/artist//500x500
    if not deezer or "/artist//" in deezer.get("picture_xl", "/artist//"):
        return {}
    return {
        "small": deezer["picture_small"],    # 56px
        "medium": deezer["picture_medium"],  # 250px
        "big": deezer["picture_big"],        # 500px
        "xl": deezer["picture_xl"],          # 1000px
    }

LASTFM_TEMPORARY = {8, 11, 16, 29}

class LastfmError(httpx.HTTPError):
    def __init__(self, code: int, message: str):
        super().__init__(f"last.fm error {code}: {message}")
        self.code = code

# last.fm allows 5 requests per second, we stay a bit below
_lastfm_lock = asyncio.Lock()
_lastfm_next = 0.0

async def _lastfm_get(method: str, params: dict) -> dict | None:
    global _lastfm_next
    if not LASTFM_KEY:
        raise LastfmError(0, "LASTFM_API_KEY is not set")
    async with _lastfm_lock:
        wait = _lastfm_next - time.monotonic()
        if wait > 0:
            await asyncio.sleep(wait)
        _lastfm_next = time.monotonic() + 0.25
        r = await _client.get(LASTFM_URL, params={**params, "method": method, "api_key": LASTFM_KEY, "format": "json"})
    if r.status_code >= 500:
        r.raise_for_status()
    data = r.json()
    if data.get("error") == 6:  # 6 = last.fm doesnt know this artist
        return None
    if "error" in data:  # wrong key, no pro, rate limit, ... the caller tries again later
        raise LastfmError(data["error"], data.get("message", ""))
    return data

# the last.fm link from musicbrainz points to the exact page, by name alone two bands with the same name get mixed up
def _lastfm_params(mbid: str, links: dict[str, str]) -> dict:
    if m := re.search(r"last\.fm/(?:\w+/)?music/([^/?#]+)", links.get("lastFm", "")):
        return {"artist": unquote_plus(m.group(1)), "autocorrect": 0}
    return {"mbid": mbid}

# listeners are unique people who ever scrobbled them on last.fm
async def _lastfm_artist(mbid: str, links: dict[str, str]) -> dict | None:
    data = await _lastfm_get("artist.getInfo", _lastfm_params(mbid, links))
    return data["artist"] if data else None

# up to 100 artists last.fm thinks are similar, most similar first with match 0-1, [] if last.fm doesnt know them
# mbid is None for a lot of small artists, the caller has to find them by name
async def similar_artists(mbid: str, links: dict[str, str]) -> list[dict]:
    data = await _lastfm_get("artist.getSimilar", {**_lastfm_params(mbid, links), "limit": 100})
    hits = (data or {}).get("similarartists", {}).get("artist", [])
    return [
        {"mbid": a.get("mbid") or None, "name": a["name"], "match": float(a["match"])}
        for a in hits if a.get("name") and float(a.get("match", 0)) > 0
    ]

# everything we can get for one artist, None if the mbid doesnt exist
async def fetch_artist(mbid: str, deezer_id: int | None = None) -> dict | None:
    a = await _mb_get(f"/artist/{mbid}", {"inc": "genres tags url-rels"})
    if a is None:
        return None
    relations = a.get("relations", [])

    by_votes = lambda items: [x["name"] for x in sorted(items, key=lambda x: -x["count"]) if x["count"] > 0]
    genres = by_votes(a.get("genres", []))[:10]
    tags = [t for t in by_votes(a.get("tags", [])) if t not in genres][:10]

    # some artists have more than one deezer page (radiohead has 2), take the one with the most fans
    candidates = await asyncio.gather(*(_deezer_artist(i) for i in _deezer_ids(relations)[:3]))
    deezer = max((c for c in candidates if c), key=lambda c: c.get("nb_fan", 0), default=None)
    if deezer is None and deezer_id:
        deezer = await _deezer_artist(deezer_id)
    if deezer is None:
        deezer = await _deezer_by_name(a["name"])

    links = _links(relations)
    if deezer:
        links["deezer"] = deezer["link"]

    complete = True
    try:
        lastfm = await _lastfm_artist(a["id"], links)
    except httpx.HTTPError as e:
        lastfm = None  # last.fm down or no pro key, the rest is still worth saving
        complete = isinstance(e, LastfmError) and e.code not in LASTFM_TEMPORARY
    if lastfm:
        links.setdefault("lastFm", lastfm["url"])

    try:
        wikipedia = await _wikipedia(links)
    except (httpx.HTTPError, ValueError):
        wikipedia = None
        complete = False

    try:
        photos = await _audiodb_photos(a["id"])
    except (httpx.HTTPError, ValueError):
        photos = None
    if photos is None:
        complete = False
    if wikipedia and wikipedia["url"]:
        links["wikipedia"] = wikipedia["url"]

    result = {
        **_basic(a),
        "genres": genres,
        "tags": tags,
        "links": links,
        "deezer_id": deezer["id"] if deezer else None,
        "images": _images(deezer),
        "listeners": int(lastfm["stats"]["listeners"]) if lastfm else None,
        "listen_count": int(lastfm["stats"]["playcount"]) if lastfm else None,
        "album_count": deezer.get("nb_album") if deezer else None,
        "bio": _bio(lastfm) or (wikipedia["bio"] if wikipedia else None),
        "photos": photos,
        "complete": complete,
    }
    if lastfm is None:
        result.pop("listeners")
        result.pop("listen_count")
    if result["bio"] is None:
        result.pop("bio")
    if result["photos"] is None:
        result.pop("photos")
    return result
