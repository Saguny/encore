import asyncio
from typing import Any

import httpx
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request
from pydantic import BaseModel

from app import music_api
from app.auth import ROLE_DISABLED, require_user
from app.db import get_pool, like_pattern
from app.routes.auth import NOT_LOGGED_IN, ErrorOut

router = APIRouter(prefix="/api")

DETAILS_MAX_AGE_DAYS = 30  # after that genres/photos/links get fetched again
DETAILS_RETRY_HOURS = 1
SEARCH_CACHE_DAYS = 7      # same search within a week doesnt ask musicbrainz again
IMPORT_MAX_SECONDS = 4
DETAILS_MAX_SECONDS = 8


class ArtistShort(BaseModel):
    id: int
    mbid: str | None
    name: str
    type: str | None
    country: str | None
    disambiguation: str | None
    image: str | None  # 250px, None if we dont have the details yet

class ArtistPreview(BaseModel):
    id: int | None
    deezer_id: int | None
    name: str
    country: str | None = None
    disambiguation: str | None = None
    image: str | None

class ArtistId(BaseModel):
    id: int

class PopularArtist(BaseModel):
    id: int
    name: str
    image: str | None
    recent_count: int
    total_count: int

class ArtistImages(BaseModel):
    small: str | None = None   # 56px
    medium: str | None = None  # 250px
    big: str | None = None     # 500px
    xl: str | None = None      # 1000px

class ArtistOut(BaseModel):
    id: int
    mbid: str | None
    name: str
    type: str | None
    country: str | None
    disambiguation: str | None
    begin_year: int | None
    end_year: int | None
    ended: bool
    genres: list[str]
    tags: list[str]
    links: dict[str, str]
    images: ArtistImages
    listeners: int | None     # last.fm, unique people who ever scrobbled them
    listen_count: int | None  # last.fm, total scrobbles
    album_count: int | None
    bio: str | None
    photos: list[str]
    encore_count: int  # how many encore users have them as a favorite
    is_encored: bool   # did YOU encore them
    seen_count: int
    seen_by_count: int
    my_seen_count: int


NOT_FOUND: dict[int | str, dict[str, Any]] = {404: {"model": ErrorOut, "description": "Artist not found"}}
MUSIC_API_DOWN: dict[int | str, dict[str, Any]] = {503: {"model": ErrorOut, "description": "Deezer not reachable"}}

BASIC_COLUMNS = ["mbid", "name", "type", "country", "disambiguation", "begin_year", "end_year", "ended"]


# helpers

# saves search results, only the basic columns so we dont overwrite genres/photos we already have
async def _save_basic(conn, artists: list[dict]) -> None:
    if not artists:
        return
    cols = ", ".join(BASIC_COLUMNS)
    placeholders = ", ".join(f"${i}" for i in range(1, len(BASIC_COLUMNS) + 1))
    updates = ", ".join(f"{c} = EXCLUDED.{c}" for c in BASIC_COLUMNS if c != "mbid")
    await conn.executemany(
        f"INSERT INTO artists ({cols}) VALUES ({placeholders}) "
        f"ON CONFLICT (mbid) DO UPDATE SET {updates}, updated_at = NOW()",
        [tuple(a[c] for c in BASIC_COLUMNS) for a in artists],
    )

async def _search_musicbrainz(q: str, limit: int, request: Request, remote: bool = False) -> list[str]:
    pool = get_pool()
    cached = await pool.fetchval(
        "SELECT mbids FROM artist_searches WHERE query = $1 AND searched_at > NOW() - make_interval(days => $2)",
        q.lower(), SEARCH_CACHE_DAYS,
    )
    if cached is not None and not remote:
        return cached
    try:
        found = await music_api.search_artists(q, limit, request.is_disconnected)
    except httpx.HTTPError:
        return []  # musicbrainz down, local results still work
    mbids = [a["mbid"] for a in found]
    await _save_basic(pool, found)
    await pool.execute(
        "INSERT INTO artist_searches (query, mbids) VALUES ($1, $2) "
        "ON CONFLICT (query) DO UPDATE SET mbids = EXCLUDED.mbids, searched_at = NOW()",
        q.lower(), mbids,
    )
    return mbids

ARTIST_TABLES = {"log_artists": "log_id", "list_items": "list_id", "encores": "user_id", "discover_dismissed": "user_id"}

async def _link_musicbrainz(artist_id: int) -> int:
    pool = get_pool()
    artist = await pool.fetchrow("SELECT deezer_id, name FROM artists WHERE id = $1 AND mbid IS NULL", artist_id)
    if artist is None:
        return artist_id
    found = await music_api.find_on_musicbrainz(artist["deezer_id"], artist["name"])
    if found is None:
        await pool.execute("UPDATE artists SET details_at = NOW() WHERE id = $1", artist_id)
        return artist_id

    async with pool.acquire() as conn, conn.transaction():
        await conn.execute("SELECT pg_advisory_xact_lock(hashtext($1))", found["mbid"])
        known_id = await conn.fetchval("SELECT id FROM artists WHERE mbid = $1", found["mbid"])
        if known_id is None:
            await conn.execute("UPDATE artists SET mbid = $2 WHERE id = $1", artist_id, found["mbid"])
            return artist_id
        if known_id == artist_id:
            return artist_id
        for table, key in ARTIST_TABLES.items():
            await conn.execute(
                f"UPDATE {table} t SET artist_id = $2 WHERE artist_id = $1 "
                f"AND NOT EXISTS (SELECT 1 FROM {table} o WHERE o.{key} = t.{key} AND o.artist_id = $2)",
                artist_id, known_id,
            )
            await conn.execute(f"DELETE FROM {table} WHERE artist_id = $1", artist_id)
        await conn.execute("DELETE FROM artists WHERE id = $1", artist_id)
        return known_id

async def _refresh_details(artist_id: int) -> None:
    artist = await get_pool().fetchrow("SELECT mbid, deezer_id FROM artists WHERE id = $1", artist_id)
    if artist is None or artist["mbid"] is None:
        return
    data = await music_api.fetch_artist(artist["mbid"], artist["deezer_id"])
    if data is None:
        return  # deleted on musicbrainz, keep what we have
    data.pop("mbid")  # merged artists come back with a new mbid, we keep ours
    age_hours = 0 if data.pop("complete") else DETAILS_MAX_AGE_DAYS * 24 - DETAILS_RETRY_HOURS
    sets = ", ".join(f"{c} = ${i}" for i, c in enumerate(data, start=3))
    await get_pool().execute(
        f"UPDATE artists SET {sets}, details_at = NOW() - make_interval(hours => $2), updated_at = NOW() WHERE id = $1",
        artist_id, age_hours, *data.values(),
    )

_fetching: set[int] = set()  # artists that are being fetched right now, so two background tasks dont fetch the same one

# runs after a log got saved (BackgroundTasks) so saving isnt slow, a festival with 40 new artists takes ~45s
async def fetch_missing_details(artist_ids: list[int]) -> None:
    rows = await get_pool().fetch(
        "SELECT id FROM artists WHERE id = ANY($1::int[]) "
        "AND (details_at IS NULL OR details_at < NOW() - make_interval(days => $2))",
        artist_ids, DETAILS_MAX_AGE_DAYS,
    )
    for r in rows:
        if r["id"] in _fetching:
            continue
        _fetching.add(r["id"])
        try:
            # checked again because this task might have waited a while and someone else already did it
            fresh = await get_pool().fetchval(
                "SELECT details_at > NOW() - make_interval(days => $2) FROM artists WHERE id = $1", r["id"], DETAILS_MAX_AGE_DAYS,
            )
            if not fresh:
                await _refresh_details(await _link_musicbrainz(r["id"]))
        except httpx.HTTPError:
            pass  # musicbrainz down, we try again next time
        finally:
            _fetching.discard(r["id"])


# routes, /artist/search has to be above /artist/{artist_id} or fastapi thinks "search" is an id

@router.get("/artist/popular", response_model=list[PopularArtist], summary="Most logged artists lately, filled up with the all time most logged",
            dependencies=[Depends(require_user)], responses=NOT_LOGGED_IN)
async def popular_artists(
    days: int = Query(7, ge=1, le=365),
    limit: int = Query(12, ge=1, le=50),
):
    rows = await get_pool().fetch(
        "SELECT a.id, a.name, a.images->>'medium' AS image, "
        "       COUNT(*) FILTER (WHERE l.created_at > NOW() - make_interval(days => $2)) AS recent_count, "
        "       COUNT(*) AS total_count "
        "FROM log_artists la JOIN logs l ON l.id = la.log_id JOIN users u ON u.id = l.user_id "
        "JOIN artists a ON a.id = la.artist_id "
        "WHERE u.role <> $1 "
        "GROUP BY a.id "
        "ORDER BY recent_count DESC, total_count DESC, a.listeners DESC NULLS LAST "
        "LIMIT $3",
        ROLE_DISABLED, days, limit,
    )
    return [dict(r) for r in rows]

@router.get("/artist/search", response_model=list[ArtistShort], summary="Search artists on MusicBrainz, slow, /artist/preview is the fast one",
            dependencies=[Depends(require_user)], responses=NOT_LOGGED_IN)
async def search_artists(
    request: Request,
    q: str = Query(min_length=2, max_length=100),
    limit: int = Query(10, ge=1, le=25),
    remote: bool = Query(False, description="Always ask MusicBrainz, for a 'not the right one? search more' button"),
):
    q = q.strip()
    try:
        mbids = await _search_musicbrainz(q, limit, request, remote)
    except music_api.Gone:
        return []

    # local matches + what musicbrainz found (also finds "Sigur Ros" -> "Sigur Rós" through mbids)
    pattern = "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
    rows = await get_pool().fetch(
        "SELECT id, mbid, name, type, country, disambiguation, images->>'medium' AS image FROM artists "
        "WHERE name ILIKE $1 OR mbid = ANY($2::text[]) "
        "ORDER BY LOWER(name) = LOWER($3) DESC, array_position($2::text[], mbid) NULLS LAST, "
        "         listeners DESC NULLS LAST, similarity(name, $3) DESC "
        "LIMIT $4",
        pattern, mbids, q, limit,
    )
    return [dict(r) for r in rows]

@router.get("/artist/preview", response_model=list[ArtistPreview], summary="Search artists, only names and photos",
            dependencies=[Depends(require_user)], responses=NOT_LOGGED_IN)
async def preview_artists(
    request: Request,
    q: str = Query(min_length=2, max_length=100),
    limit: int = Query(10, ge=1, le=25),
):
    q = q.strip()
    try:
        hits = await music_api.search_deezer(q)
    except httpx.HTTPError:
        hits = []

    async def ours_matching(mbids: list[str]):
        return await get_pool().fetch(
            "SELECT id, deezer_id, name, country, disambiguation, images->>'medium' AS image, "
            "       details_at IS NOT NULL OR deezer_id IS NOT NULL AS known "
            "FROM artists WHERE name ILIKE $1 OR deezer_id = ANY($2::bigint[]) OR mbid = ANY($5::text[]) "
            "ORDER BY LOWER(name) = LOWER($3) DESC, known DESC, array_position($5::text[], mbid) NULLS LAST, "
            "         listeners DESC NULLS LAST, similarity(name, $3) DESC "
            "LIMIT $4",
            like_pattern(q), [h["deezer_id"] for h in hits], q, limit, mbids,
        )

    rows = await ours_matching([])
    if not any(music_api.is_close(q, a["name"]) for a in [*rows, *hits]):
        try:
            rows = await ours_matching(await _search_musicbrainz(q, limit, request))
        except music_api.Gone:
            return []

    ours = {r["deezer_id"] for r in rows}
    new = [{"id": None, **h} for h in hits if h["deezer_id"] not in ours]
    new_names = {music_api.plain_name(h["name"]) for h in new}
    known = [dict(r) for r in rows if r["known"] or music_api.plain_name(r["name"]) not in new_names]

    plain_q = music_api.plain_name(q)
    return sorted(known + new, key=lambda a: music_api.plain_name(a["name"]) != plain_q)[:limit]

@router.post("/artist/deezer/{deezer_id}", response_model=ArtistId, summary="Save an artist from /artist/preview that has no id yet",
             dependencies=[Depends(require_user)], responses=NOT_LOGGED_IN | NOT_FOUND | MUSIC_API_DOWN)
async def import_artist(deezer_id: int):
    pool = get_pool()
    if artist_id := await pool.fetchval("SELECT id FROM artists WHERE deezer_id = $1 ORDER BY id LIMIT 1", deezer_id):
        return {"id": artist_id}
    try:
        artist = await music_api.deezer_artist(deezer_id)
    except httpx.HTTPError:
        raise HTTPException(503, "Could not load this artist right now, try again in a moment")
    if artist is None:
        raise HTTPException(404, "Artist not found")
    try:
        async with asyncio.timeout(IMPORT_MAX_SECONDS):
            artist |= await music_api.find_on_musicbrainz(deezer_id, artist["name"]) or {}
    except (httpx.HTTPError, TimeoutError):
        pass
    cols = list(artist)
    conflict = "(mbid)" if "mbid" in artist else "(deezer_id) WHERE mbid IS NULL"
    return {"id": await pool.fetchval(
        f"INSERT INTO artists ({', '.join(cols)}) VALUES ({', '.join(f'${i}' for i in range(1, len(cols) + 1))}) "
        f"ON CONFLICT {conflict} DO UPDATE SET deezer_id = COALESCE(artists.deezer_id, EXCLUDED.deezer_id), "
        "    images = CASE WHEN artists.images = '{}' THEN EXCLUDED.images ELSE artists.images END "
        "RETURNING id",
        *artist.values(),
    )}

@router.get("/artist/{artist_id}", response_model=ArtistOut, summary="Everything we know about an artist",
            responses=NOT_LOGGED_IN | NOT_FOUND)
async def get_artist(artist_id: int, background: BackgroundTasks, user: dict = Depends(require_user)):
    pool = get_pool()
    row = await pool.fetchrow(
        "SELECT details_at > NOW() - make_interval(days => $2) AS fresh FROM artists WHERE id = $1",
        artist_id, DETAILS_MAX_AGE_DAYS,
    )
    if row is None:
        raise HTTPException(404, "Artist not found")
    if not row["fresh"]:  # NULL (never fetched) or too old
        try:
            async with asyncio.timeout(DETAILS_MAX_SECONDS):
                artist_id = await _link_musicbrainz(artist_id)
                await _refresh_details(artist_id)
        except (httpx.HTTPError, TimeoutError):
            background.add_task(fetch_missing_details, [artist_id])  # shows what we have
    row = await pool.fetchrow(
        "SELECT a.*, "
        "       (SELECT COUNT(*) FROM encores e JOIN users u ON u.id = e.user_id WHERE e.artist_id = a.id AND u.role <> $3) AS encore_count, "
        "       EXISTS (SELECT 1 FROM encores e WHERE e.artist_id = a.id AND e.user_id = $2) AS is_encored, "
        "       s.seen_count, s.seen_by_count, s.my_seen_count "
        "FROM artists a "
        "CROSS JOIN LATERAL (SELECT COUNT(*) AS seen_count, COUNT(DISTINCT l.user_id) AS seen_by_count, "
        "                           COUNT(*) FILTER (WHERE l.user_id = $2) AS my_seen_count "
        "                    FROM log_artists la JOIN logs l ON l.id = la.log_id JOIN users u ON u.id = l.user_id "
        "                    WHERE la.artist_id = a.id AND u.role <> $3 AND l.date_start <= CURRENT_DATE) s "
        "WHERE a.id = $1",
        artist_id, user["id"], ROLE_DISABLED,
    )
    if row is None:
        raise HTTPException(404, "Artist not found")
    return dict(row)