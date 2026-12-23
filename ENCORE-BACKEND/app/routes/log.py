from contextlib import contextmanager
from datetime import date, datetime, time
from decimal import Decimal
from typing import Annotated, Any, Literal

from asyncpg import CheckViolationError, ForeignKeyViolationError, UniqueViolationError
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from pydantic import BaseModel, Field, StringConstraints, field_validator, model_validator

from app.auth import ROLE_ADMIN, ROLE_DISABLED, require_user
from app.currency import convert_log, factor, get_rates, user_currency
from app.db import get_pool, like_pattern
from app.routes.artists import fetch_missing_details
from app.routes.auth import NOT_LOGGED_IN, ErrorOut

router = APIRouter(prefix="/api")

# some reusable field types, strip/upper/lower happens before saving so something like " de" becomes "DE"
ShortText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Tag = Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, min_length=1, max_length=30)]
Country = Annotated[str, StringConstraints(strip_whitespace=True, to_upper=True, pattern=r"^[A-Za-z]{2}$")]  # ISO like DE
Rating = Annotated[int, Field(ge=1, le=10)]
Price = Annotated[Decimal, Field(ge=0, max_digits=12, decimal_places=2)]  # matches NUMERIC(12,2), 0 = free
Notes = Annotated[str, Field(max_length=5000)]
Url = Annotated[str, Field(max_length=500, pattern=r"^https?://")]
ArtistId = Annotated[int, Field(gt=0)]  # id from GET /api/artist/search
LogDate = Annotated[date, Field(ge=date(1900, 1, 1), le=date(2100, 12, 31))]

# these live in other tables, everything else is a column in logs
RELATION_FIELDS = {"headliners", "supports", "artists", "photos", "merch"}
# everything that has money in it, always in logs.currency
COST_FIELDS = {"price", "travel_cost", "other_cost", "merch"}


# input

class PhotoIn(BaseModel):
    url: Url
    caption: str | None = Field(default=None, max_length=300)

class MerchItem(BaseModel):
    item: ShortText
    price: Price | None = None

class LogFields(BaseModel):
    venue: ShortText | None = None
    city: ShortText
    country: Country
    date_start: LogDate
    time_start: time | None = None
    date_end: LogDate | None = None  # None = same day
    time_end: time | None = None
    rating: Rating | None = None
    notes: Notes | None = None  # "Review" in the form
    favorite_moment: Notes | None = None
    tags: list[Tag] = Field(default_factory=list, max_length=20)
    # costs, all optional, always in the users currency setting
    price: Price | None = None  # ticket
    ticket_tier: ShortText | None = None
    travel_cost: Price | None = None
    other_cost: Price | None = None
    merch: list[MerchItem] = Field(default_factory=list, max_length=50)  # empty = bought nothing
    # media
    snapshot_url: Url | None = None
    photos: list[PhotoIn] = Field(default_factory=list, max_length=20)

    @field_validator("tags")
    @classmethod
    def unique_tags(cls, v):
        return list(dict.fromkeys(v))

    @model_validator(mode="after")
    def end_after_start(self):
        if self.date_end and self.date_end < self.date_start:
            raise ValueError("date_end can't be before date_start")
        return self

class ShowCreate(LogFields):
    type: Literal["show"]
    name: ShortText | None = None  # optional tour name
    headliners: list[ArtistId] = Field(min_length=1, max_length=20)
    supports: list[ArtistId] = Field(default_factory=list, max_length=20)

class FestivalCreate(LogFields):
    type: Literal["festival"]
    name: ShortText
    artists: list[ArtistId] = Field(default_factory=list, max_length=200)  # seen artists, no supports

# pydantic looks at "type" and picks the right model, docs show both
LogCreate = Annotated[ShowCreate | FestivalCreate, Field(discriminator="type")]

# everything optional, only sent fields get changed, sending artists/photos/merch replaces the whole list
class LogPatch(BaseModel):
    name: ShortText | None = None
    venue: ShortText | None = None
    city: ShortText | None = None
    country: Country | None = None
    date_start: LogDate | None = None
    time_start: time | None = None
    date_end: LogDate | None = None
    time_end: time | None = None
    rating: Rating | None = None
    notes: Notes | None = None
    favorite_moment: Notes | None = None
    tags: list[Tag] | None = Field(default=None, max_length=20)
    price: Price | None = None
    ticket_tier: ShortText | None = None
    travel_cost: Price | None = None
    other_cost: Price | None = None
    merch: list[MerchItem] | None = Field(default=None, max_length=50)
    snapshot_url: Url | None = None
    headliners: list[ArtistId] | None = Field(default=None, min_length=1, max_length=20)  # shows only
    supports: list[ArtistId] | None = Field(default=None, max_length=20)                  # shows only
    artists: list[ArtistId] | None = Field(default=None, max_length=200)                  # festivals only
    photos: list[PhotoIn] | None = Field(default=None, max_length=20)

    # required or NOT NULL, so null is not allowed, just leave them out
    @field_validator("city", "country", "date_start", "tags", "merch",
                     "headliners", "supports", "artists", "photos")
    @classmethod
    def not_null(cls, v):
        if v is None:
            raise ValueError("can't be null, leave the field out instead")
        return v

    @field_validator("tags")
    @classmethod
    def unique_tags(cls, v):
        return list(dict.fromkeys(v)) if v else v


# output

class LogUser(BaseModel):
    id: int
    username: str
    avatar_url: str | None

class LogArtist(BaseModel):
    id: int
    name: str
    role: Literal["headliner", "support"]  # festivals only have headliner
    image: str | None  # 250px
    photos: list[str]

class PhotoOut(BaseModel):
    id: int
    url: str
    caption: str | None

class MerchOut(BaseModel):
    item: str
    price: float | None

class LogOut(BaseModel):
    id: int
    type: Literal["show", "festival"]
    user: LogUser
    name: str | None
    venue: str | None
    city: str | None
    country: str | None
    date_start: date
    time_start: time | None
    date_end: date | None
    time_end: time | None
    rating: int | None
    notes: str | None
    favorite_moment: str | None
    tags: list[str]
    price: float | None
    ticket_tier: str | None
    travel_cost: float | None
    other_cost: float | None
    currency: str           # the viewers currency, all costs are converted into it
    original_currency: str  # what the author entered it in, if different the numbers are converted (show a ≈)
    merch: list[MerchOut]
    snapshot_url: str | None
    artists: list[LogArtist]  # headliners first then supports, each in the order they were entered
    photos: list[PhotoOut]
    comment_count: int
    created_at: datetime


NOT_FOUND: dict[int | str, dict[str, Any]] = {404: {"model": ErrorOut, "description": "Log not found"}}
NOT_YOURS: dict[int | str, dict[str, Any]] = {403: {"model": ErrorOut, "description": "Not your log"}}


# helpers

# one query that builds the whole log incl artists photos merch and comment count as json so we dont need 5 queries
LOG_SELECT = """
SELECT l.id, l.type, l.name, l.venue, l.city, l.country,
       l.date_start, l.time_start, l.date_end, l.time_end,
       l.rating, l.notes, l.favorite_moment, l.tags,
       l.price, l.ticket_tier, l.travel_cost, l.other_cost, l.currency,
       l.snapshot_url, l.created_at,
       json_build_object('id', u.id, 'username', u.username, 'avatar_url', u.avatar_url) AS "user",
       COALESCE((
           SELECT json_agg(json_build_object('id', a.id, 'name', a.name, 'role', la.role,
                                             'image', a.images->>'medium', 'photos', a.photos)
                           ORDER BY la.role, la.position)
           FROM log_artists la JOIN artists a ON a.id = la.artist_id
           WHERE la.log_id = l.id
       ), '[]') AS artists,
       COALESCE((
           SELECT json_agg(json_build_object('id', p.id, 'url', p.url, 'caption', p.caption)
                           ORDER BY p.position)
           FROM log_photos p WHERE p.log_id = l.id
       ), '[]') AS photos,
       COALESCE((
           SELECT json_agg(json_build_object('item', m.item, 'price', m.price) ORDER BY m.position)
           FROM log_merch m WHERE m.log_id = l.id
       ), '[]') AS merch,
       (SELECT COUNT(*) FROM log_comments c JOIN users cu ON cu.id = c.user_id
        WHERE c.log_id = l.id AND cu.role <> 0) AS comment_count  -- 0 = disabled, their comments are hidden
FROM logs l
JOIN users u ON u.id = l.user_id
"""

async def _fetch_log(conn, log_id: int) -> dict:
    # logs of disabled users are hidden
    row = await conn.fetchrow(LOG_SELECT + " WHERE l.id = $1 AND u.role <> $2", log_id, ROLE_DISABLED)
    if row is None:
        raise HTTPException(404, "Log not found")
    return dict(row)

# artists come as ids from /api/artist/search, unknown ids fail with ForeignKeyViolation 422
async def _replace_artists(conn, log_id: int, role: str, artist_ids: list[int]) -> None:
    if len(set(artist_ids)) != len(artist_ids):
        raise HTTPException(422, "The same artist is listed twice")
    await conn.execute("DELETE FROM log_artists WHERE log_id = $1 AND role = $2", log_id, role)
    if not artist_ids:
        return
    # WITH ORDINALITY numbers the array so we keep the order the user picked them in
    await conn.execute(
        "INSERT INTO log_artists (log_id, artist_id, role, position) "
        "SELECT $1::int, artist_id, $2::text, ord - 1 "
        "FROM unnest($3::int[]) WITH ORDINALITY AS t(artist_id, ord)",
        log_id, role, artist_ids,
    )

async def _replace_photos(conn, log_id: int, photos: list[dict]) -> None:
    await conn.execute("DELETE FROM log_photos WHERE log_id = $1", log_id)
    if not photos:
        return
    await conn.execute(
        "INSERT INTO log_photos (log_id, url, caption, position) "
        "SELECT $1::int, url, caption, ord - 1 "
        "FROM unnest($2::text[], $3::text[]) WITH ORDINALITY AS t(url, caption, ord)",
        log_id, [p["url"] for p in photos], [p.get("caption") for p in photos],
    )

async def _replace_merch(conn, log_id: int, merch: list[dict]) -> None:
    await conn.execute("DELETE FROM log_merch WHERE log_id = $1", log_id)
    if not merch:
        return
    await conn.execute(
        "INSERT INTO log_merch (log_id, item, price, position) "
        "SELECT $1::int, item, price, ord - 1 "
        "FROM unnest($2::text[], $3::numeric[]) WITH ORDINALITY AS t(item, price, ord)",
        log_id, [m["item"] for m in merch], [m.get("price") for m in merch],
    )

# turns db constraint errors into readable 422s instead of a 500 :P
@contextmanager
def _db_errors():
    try:
        yield
    except UniqueViolationError:  # only log_artists (log_id, artist_id) can hit this here
        raise HTTPException(422, "An artist can't be headliner and support at the same time")
    except ForeignKeyViolationError:
        raise HTTPException(422, "Unknown artist id, pick artists from /api/artist/search")
    except CheckViolationError:
        raise HTTPException(422, "Fields don't fit together: festivals need a name, "
                                 "date_end can't be before date_start, costs can't be negative")

def _artist_ids(data: dict) -> list[int]:
    return data.get("headliners", []) + data.get("supports", []) + data.get("artists", [])


# routes

@router.post("/log", status_code=201, response_model=LogOut, summary="Log a show or festival",
             responses=NOT_LOGGED_IN)
async def create_log(body: LogCreate, background: BackgroundTasks, user: dict = Depends(require_user)):
    rates = await get_rates()
    data = body.model_dump()
    data["currency"] = user_currency(user, rates)  # costs are typed in the users currency
    cols = {k: v for k, v in data.items() if k not in RELATION_FIELDS}
    names = ", ".join(cols)
    placeholders = ", ".join(f"${i}" for i in range(2, len(cols) + 2))

    async with get_pool().acquire() as conn:
        # all or nothing, if an artist insert fails the log isnt created either 
        with _db_errors():
            async with conn.transaction():
                log_id = await conn.fetchval(
                    f"INSERT INTO logs (user_id, {names}) VALUES ($1, {placeholders}) RETURNING id",
                    user["id"], *cols.values(),
                )
                if data["type"] == "show":
                    await _replace_artists(conn, log_id, "headliner", data["headliners"])
                    await _replace_artists(conn, log_id, "support", data["supports"])
                else:
                    await _replace_artists(conn, log_id, "headliner", data["artists"])
                await _replace_photos(conn, log_id, data["photos"])
                await _replace_merch(conn, log_id, data["merch"])
        log = await _fetch_log(conn, log_id)

    # genres/photos/links for artists we only know from search, runs after the response is sent
    background.add_task(fetch_missing_details, _artist_ids(data))
    return convert_log(log, data["currency"], rates)

@router.get("/log", response_model=list[LogOut], summary="List shows and festivals, newest first",
            responses=NOT_LOGGED_IN)
async def list_logs(
    user: dict = Depends(require_user),
    username: str | None = Query(None, description="Only logs from this user"),
    type_: Literal["show", "festival"] | None = Query(None, alias="type"),
    artist_id: int | None = Query(None, description="Only logs where this artist played"),
    tag: str | None = None,
    country: str | None = Query(None, pattern=r"^([A-Za-z]{2})?$", description="Only logs in this country, ISO like DE"),
    q: str | None = Query(None, max_length=100, description="Search in name, artists, venue, city, country, date and username"),
    when: Literal["past", "upcoming"] | None = Query(None, description="Only shows that are over, today or later :P"),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    where = ["u.role <> $1"]
    params: list[Any] = [ROLE_DISABLED]

    if username:
        params.append(username)
        where.append(f"LOWER(u.username) = LOWER(${len(params)})")
    if type_:
        params.append(type_)
        where.append(f"l.type = ${len(params)}")
    if artist_id:
        params.append(artist_id)
        where.append(f"EXISTS (SELECT 1 FROM log_artists la WHERE la.log_id = l.id AND la.artist_id = ${len(params)})")
    if tag:
        params.append(tag.strip().lower())
        where.append(f"l.tags @> ARRAY[${len(params)}::text]")  # uses a GIN index (dont ask me)
    if country:
        params.append(country.upper())
        where.append(f"l.country = ${len(params)}")
    if q and q.strip():
        params.append(like_pattern(q.strip()))
        n = f"${len(params)}"
        where.append(
            f"(l.name ILIKE {n} OR l.venue ILIKE {n} OR l.city ILIKE {n} OR l.country ILIKE {n} "
            f"OR l.date_start::text LIKE {n} OR u.username ILIKE {n} "
            f"OR EXISTS (SELECT 1 FROM log_artists la JOIN artists a ON a.id = la.artist_id "
            f"           WHERE la.log_id = l.id AND a.name ILIKE {n}))"
        )
    order = "l.date_start DESC, l.id DESC"
    if when == "past":
        where.append("COALESCE(l.date_end, l.date_start) < CURRENT_DATE")
    elif when == "upcoming":
        where.append("COALESCE(l.date_end, l.date_start) >= CURRENT_DATE")
        order = "l.date_start, l.id"

    params += [limit, offset]
    rows = await get_pool().fetch(
        LOG_SELECT + " WHERE " + " AND ".join(where)
        + f" ORDER BY {order} LIMIT ${len(params) - 1} OFFSET ${len(params)}",
        *params,
    )
    rates = await get_rates()
    cur = user_currency(user, rates)
    return [convert_log(dict(r), cur, rates) for r in rows]

@router.get("/log/{log_id}", response_model=LogOut, summary="Get one show or festival",
            responses=NOT_LOGGED_IN | NOT_FOUND)
async def get_log(log_id: int, user: dict = Depends(require_user)):
    rates = await get_rates()
    cur = user_currency(user, rates)
    return convert_log(await _fetch_log(get_pool(), log_id), cur, rates)

@router.patch("/log/{log_id}", response_model=LogOut, summary="Edit your show or festival",
              responses=NOT_LOGGED_IN | NOT_FOUND | NOT_YOURS)
async def update_log(log_id: int, body: LogPatch, background: BackgroundTasks, user: dict = Depends(require_user)):
    fields = body.model_dump(exclude_unset=True)
    rates = await get_rates()  # before the transaction, it might have to ask the rates api
    cur = user_currency(user, rates)

    async with get_pool().acquire() as conn:
        with _db_errors():
            async with conn.transaction():
                # FOR UPDATE so two tabs editing the same log dont mix their artist lists
                log = await conn.fetchrow("SELECT user_id, type, currency FROM logs WHERE id = $1 FOR UPDATE", log_id)
                if log is None:
                    raise HTTPException(404, "Log not found")
                if log["user_id"] != user["id"]:
                    raise HTTPException(403, "You can only edit your own logs")

                wrong = {"artists"} if log["type"] == "show" else {"headliners", "supports"}
                if bad := wrong & fields.keys():
                    raise HTTPException(422, f"{', '.join(sorted(bad))} not allowed for a {log['type']}")

                # the form shows costs in the users currency, if they changed it since logging
                # we first move all costs of this log over so old and new numbers fit together
                if COST_FIELDS & fields.keys() and log["currency"] != cur:
                    f = factor(log["currency"], cur, rates)
                    await conn.execute(
                        "UPDATE logs SET price = ROUND(price * $2, 2), travel_cost = ROUND(travel_cost * $2, 2), "
                        "other_cost = ROUND(other_cost * $2, 2), currency = $3 WHERE id = $1",
                        log_id, f, cur,
                    )
                    await conn.execute("UPDATE log_merch SET price = ROUND(price * $2, 2) WHERE log_id = $1", log_id, f)

                cols = {k: v for k, v in fields.items() if k not in RELATION_FIELDS}
                if cols:
                    sets = ", ".join(f"{name} = ${i}" for i, name in enumerate(cols, start=2))
                    await conn.execute(f"UPDATE logs SET {sets} WHERE id = $1", log_id, *cols.values())

                if "headliners" in fields:
                    await _replace_artists(conn, log_id, "headliner", fields["headliners"])
                if "supports" in fields:
                    await _replace_artists(conn, log_id, "support", fields["supports"])
                if "artists" in fields:
                    await _replace_artists(conn, log_id, "headliner", fields["artists"])
                if "photos" in fields:
                    await _replace_photos(conn, log_id, fields["photos"])
                if "merch" in fields:
                    await _replace_merch(conn, log_id, fields["merch"])
        result = await _fetch_log(conn, log_id)

    if ids := _artist_ids(fields):
        background.add_task(fetch_missing_details, ids)
    return convert_log(result, cur, rates)

@router.delete("/log/{log_id}", status_code=204, summary="Delete your show or festival (admins can delete any)",
               responses=NOT_LOGGED_IN | NOT_FOUND | NOT_YOURS)
async def delete_log(log_id: int, user: dict = Depends(require_user)):
    owner = await get_pool().fetchval("SELECT user_id FROM logs WHERE id = $1", log_id)
    if owner is None:
        raise HTTPException(404, "Log not found")
    if owner != user["id"] and user["role"] != ROLE_ADMIN:
        raise HTTPException(403, "You can only delete your own logs")
    # artists, photos, merch, comments and list items go away through ON DELETE CASCADE
    await get_pool().execute("DELETE FROM logs WHERE id = $1", log_id)