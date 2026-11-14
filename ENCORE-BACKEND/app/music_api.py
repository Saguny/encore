import asyncio
import logging
import os
import re
import time
from urllib.parse import urlparse, unquote_plus

import httpx

MB_URL = "https://musicbrainz.org/ws/2"
DEEZER_URL = "https://api.deezer.com"
LASTFM_URL = "https://ws.audioscrobbler.com/2.0/"
LASTFM_KEY = os.environ.get("LASTFM_API_KEY")  # free at https://www.last.fm/api/account/create

if not LASTFM_KEY:
    logging.getLogger("uvicorn.error").warning("LASTFM_API_KEY is not set. Please set a LASTFM_API_KEY in your .env file to get Last.fm data. Popularity data will be unavailable.")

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

async def _mb_get(path: str, params: dict) -> dict | None:
    global _mb_next
    for attempt in range(3):
        async with _mb_lock:
            wait = _mb_next - time.monotonic()
            if wait > 0:
                await asyncio.sleep(wait)
            _mb_next = time.monotonic() + 1.1
            r = await _client.get(MB_URL + path, params={**params, "fmt":"json"})
            if r.status_code != 503:
                break
            await asyncio.sleep(1 + attempt)
    if r.status_code in (400, 404):
        return None
    r.raise_for_status()
    return r.json()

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

async def search_artists(q: str, limit: int = 10) -> list[dict]:
    data = await _mb_get("/artist", {"query": _escape(q), "limit": limit}) or {}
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

# listeners are unique people who ever scrobbled them on last.fm
async def _lastfm_artist(mbid: str, links: dict[str, str]) -> dict | None:
    if not LASTFM_KEY:
        return None
    # the last.fm link from musicbrainz points to the exact page, by name alone two bands with the same name get mixed up
    if m := re.search(r"last\.fm/(?:\w+/)?music/([^/?#]+)", links.get("lastFm", "")):
        params = {"artist": unquote_plus(m.group(1)), "autocorrect": 0}
    else:
        params = {"mbid": mbid}
    r = await _client.get(LASTFM_URL, params={**params, "method": "artist.getInfo", "api_key": LASTFM_KEY, "format": "json"})
    if r.status_code >= 500:
        r.raise_for_status()
    data = r.json()
    if data.get("error") == 6:  # 6 = last.fm doesnt know this artist
        return None
    if "error" in data:  # wrong key, rate limit, ... raising means the details get fetched again next time
        raise httpx.HTTPError(f"last.fm error {data['error']}: {data.get('message')}")
    return data["artist"]

# everything we can get for one artist, None if the mbid doesnt exist
async def fetch_artist(mbid: str) -> dict | None:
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
    if deezer is None:
        deezer = await _deezer_by_name(a["name"])

    links = _links(relations)
    if deezer:
        links["deezer"] = deezer["link"]

    lastfm = await _lastfm_artist(a["id"], links)
    if lastfm:
        links.setdefault("lastFm", lastfm["url"])

    return {
        **_basic(a),
        "genres": genres,
        "tags": tags,
        "links": links,
        "deezer_id": deezer["id"] if deezer else None,
        "images": _images(deezer),
        "lastfm_listeners": int(lastfm["stats"]["listeners"]) if lastfm else None,
        "lastfm_playcount": int(lastfm["stats"]["playcount"]) if lastfm else None,
        "album_count": deezer.get("nb_album") if deezer else None,
    }
