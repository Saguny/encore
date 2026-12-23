from datetime import date, datetime
from typing import Annotated, Any, Literal

from asyncpg import ForeignKeyViolationError
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from pydantic import BaseModel, Field, StringConstraints, field_validator

from app.auth import ROLE_ADMIN, ROLE_CURATOR, ROLE_DISABLED, require_user
from app.db import get_pool, like_pattern
from app.routes.artists import fetch_missing_details
from app.routes.auth import NOT_LOGGED_IN, ErrorOut

router = APIRouter(prefix = "/api")

Title = Annotated[str, StringConstraints(strip_whitespace = True, min_length = 1, max_length = 200)]
Description = Annotated[str, Field(max_length = 1000)]
ItemId = Annotated[int, Field(gt = 0)] # either artists ids or log ids, depends on the list type
Items = Annotated[list[ItemId], Field(max_length = 500)]
Visibility = Literal["private", "public"]

FEATURE_ROLES = {ROLE_ADMIN, ROLE_CURATOR} # those who can decide list visbility and feature status



# inputssss

class ListCreate(BaseModel):
    type: Literal["artist", "log"]
    title: Title
    description: Description | None = None
    is_ranked: bool = False
    visibility: Visibility = "private"
    featured: bool = False
    items: Items = Field(default_factory = list)

class ListPatch(BaseModel):
    title: Title | None = None
    description: Description | None = None
    is_ranked: bool | None = None
    visibility: Visibility | None = None
    featured: bool | None = None
    items: Items | None = None

    @field_validator("title", "is_ranked", "visibility", "featured", "items")
    @classmethod
    def not_null(cls, v):
        if v is None:
            raise ValueError("Cant be null, leave the field out instead")
        return v



# outputssss

class ListUser(BaseModel):
    id: int
    username: str
    avatar_url: str | None

class ListArtist(BaseModel):
    id: int
    name: str
    image: str | None

class ListLog(BaseModel):
    id: int
    type: Literal["show", "festival"]
    name: str | None
    venue: str | None
    city: str | None
    country: str | None
    date_start: date
    rating: int | None
    snapshot_url: str | None
    user: ListUser
    artists: list[str]

class ListSummary(BaseModel):
    id: int
    type: Literal["artist", "log"]
    title: str
    description: str | None
    is_ranked: bool
    visibility: Visibility
    user: ListUser
    preview: list[str]
    featured: bool
    item_count: int
    created_at: datetime
    updated_at: datetime

class ListOut(ListSummary):
    artists: list[ListArtist]
    logs: list[ListLog]




NOT_FOUND: dict[int | str, dict[str, Any]] = {404: {"model": ErrorOut, "description": "List not found"}}
NOT_YOURS: dict[int | str, dict[str, Any]] = {403: {"model": ErrorOut, "description": "Not your list"}}



# helperssss

LIST_SELECT = """
SELECT li.id, li.type, li.title, li.description, li.is_ranked, li.visibility, li.featured,
       li.created_at, li.updated_at, li.user_id,
       json_build_object('id', u.id, 'username', u.username, 'avatar_url', u.avatar_url) AS "user",
       (SELECT COUNT(*) FROM list_items i WHERE i.list_id = li.id) AS item_count,
       COALESCE((
           SELECT array_agg(img ORDER BY pos) FROM (
               SELECT COALESCE(a.images->>'medium', l.snapshot_url) AS img, i.position AS pos
               FROM list_items i
               LEFT JOIN artists a ON a.id = i.artist_id
               LEFT JOIN logs l ON l.id = i.log_id
               WHERE i.list_id = li.id AND COALESCE(a.images->>'medium', l.snapshot_url) IS NOT NULL
               ORDER BY i.position LIMIT 4
           ) p
       ), '{}') AS preview
FROM lists li
JOIN users u ON u.id = li.user_id
"""

ARTIST_ITEMS = """
SELECT a.id, a.name, a.images->>'medium' AS image
FROM list_items i JOIN artists a ON a.id = i.artist_id
WHERE i.list_id = $1 ORDER BY i.position
"""

LOG_ITEMS = """
SELECT l.id, l.type, l.name, l.venue, l.city, l.country, l.date_start, l.rating, l.snapshot_url,
       json_build_object('id', u.id, 'username', u.username, 'avatar_url', u.avatar_url) AS "user",
       COALESCE((
           SELECT array_agg(a.name ORDER BY la.role, la.position)
           FROM log_artists la JOIN artists a ON a.id = la.artist_id WHERE la.log_id = l.id
       ), '{}') AS artists
FROM list_items i JOIN logs l ON l.id = i.log_id JOIN users u ON u.id = l.user_id
WHERE i.list_id = $1 AND u.role <> $2 ORDER BY i.position
"""

def _can_see(row, viewer: dict) -> bool:
    return row["user_id"] == viewer["id"] or viewer["role"] == ROLE_ADMIN or row["visibility"] == "public"

async def _fetch_list(conn, list_id: int, viewer: dict) -> dict:
    row = await conn.fetchrow(LIST_SELECT + " WHERE li.id = $1 AND u.role <> $2", list_id, ROLE_DISABLED)
    if row is None or not _can_see(row, viewer):
        raise HTTPException(404, "List not found")
    result = dict(row)
    if row["type"] == "artist":
        result["artists"] = [dict(r) for r in await conn.fetch(ARTIST_ITEMS, list_id)]
        result["logs"] = []
    else:
        result["artists"] = []
        result["logs"] = [dict(r) for r in await conn.fetch(LOG_ITEMS, list_id, ROLE_DISABLED)]
    return result

def _check_featured(data: dict, user: dict, visibility: str) -> None:
    if data.get("featured") and user["role"] not in FEATURE_ROLES:
        raise HTTPException(403, "Only a curator can feature a list")
    if data.get("featured") and visibility != "public":
        raise HTTPException(422, "A featured list has to be public")

async def _replace_items(conn, list_id: int, list_type: str, ids: list[int]) -> None:
    if len(set(ids)) != len(ids):
        raise HTTPException(422, "The same item is in the list twice")
    await conn.execute("DELETE FROM list_items WHERE list_id = $1", list_id)
    if not ids:
        return
    column = "artist_id" if list_type == "artist" else "log_id"
    try:
        await conn.execute(
            f"INSERT INTO list_items (list_id, {column}, position) "
            "SELECT $1::int, item_id, ord - 1 FROM unnest($2::int[]) WITH ORDINALITY AS t(item_id, ord)",
            list_id, ids,
        )
    except ForeignKeyViolationError:
        what = "artist id, pick artists from /api/artist/search" if list_type == "artist" else "log id"
        raise HTTPException(422, f"Unknown {what}")



# routessss

@router.post("/list", status_code=201, response_model=ListOut, summary="Make a list of artists or shows/festivals",
             responses=NOT_LOGGED_IN | {403: {"model": ErrorOut, "description": "Only a curator can feature a list"}})
async def create_list(body: ListCreate, background: BackgroundTasks, user: dict = Depends(require_user)):
    data = body.model_dump()
    _check_featured(data, user, data["visibility"])
    async with get_pool().acquire() as conn:
        async with conn.transaction():
            list_id = await conn.fetchval(
                "INSERT INTO lists (user_id, type, title, description, is_ranked, visibility, featured) "
                "VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id",
                user["id"], data["type"], data["title"], data["description"],
                data["is_ranked"], data["visibility"], data["featured"],
            )
            await _replace_items(conn, list_id, data["type"], data["items"])
        result = await _fetch_list(conn, list_id, user)
    if data["type"] == "artist":
        background.add_task(fetch_missing_details, data["items"])
    return result

@router.get("/list", response_model=list[ListSummary], summary="Browse lists",
            responses=NOT_LOGGED_IN)
async def list_lists(
    user: dict = Depends(require_user),
    username: str | None = Query(None, description="Only lists of this user, your own include private ones"),
    featured: bool | None = Query(None, description="true = only lists for the lists page"),
    type_: Literal["artist", "log"] | None = Query(None, alias="type"),
    q: str | None = Query(None, max_length=100, description="Search in title and description"),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    where = ["u.role <> $1"]
    params: list[Any] = [ROLE_DISABLED]
    if username:
        params.append(username)
        where.append(f"LOWER(u.username) = LOWER(${len(params)})")
    if featured is not None:
        params.append(featured)
        where.append(f"li.featured = ${len(params)}")
    if type_:
        params.append(type_)
        where.append(f"li.type = ${len(params)}")
    if q and q.strip():
        params.append(like_pattern(q.strip()))
        where.append(f"(li.title ILIKE ${len(params)} OR li.description ILIKE ${len(params)})")
    # private lists only show up for their owner
    params.append(user["id"])
    where.append(f"(li.visibility = 'public' OR li.user_id = ${len(params)})")

    params += [limit, offset]
    rows = await get_pool().fetch(
        LIST_SELECT + " WHERE " + " AND ".join(where)
        + f" ORDER BY li.updated_at DESC, li.id DESC LIMIT ${len(params) - 1} OFFSET ${len(params)}",
        *params,
    )
    return [dict(r) for r in rows]

@router.get("/list/{list_id}", response_model=ListOut, summary="Get one list with everything in it",
            responses=NOT_LOGGED_IN | NOT_FOUND)
async def get_list(list_id: int, user: dict = Depends(require_user)):
    async with get_pool().acquire() as conn:
        return await _fetch_list(conn, list_id, user)

@router.patch("/list/{list_id}", response_model=ListOut, summary="Edit your list",
              responses=NOT_LOGGED_IN | NOT_FOUND | NOT_YOURS)
async def update_list(list_id: int, body: ListPatch, background: BackgroundTasks, user: dict = Depends(require_user)):
    fields = body.model_dump(exclude_unset=True)
    async with get_pool().acquire() as conn:
        async with conn.transaction():
            row = await conn.fetchrow("SELECT user_id, type, visibility, featured FROM lists WHERE id = $1 FOR UPDATE", list_id)
            if row is None or not _can_see(row, user):
                raise HTTPException(404, "List not found")
            if row["user_id"] != user["id"]:
                raise HTTPException(403, "You can only edit your own lists")

            visibility = fields.get("visibility", row["visibility"])
            if fields.get("featured"):
                _check_featured(fields, user, visibility)
            elif visibility == "private" and row["featured"] and "featured" not in fields:
                fields["featured"] = False

            cols = {k: v for k, v in fields.items() if k != "items"}
            sets = ", ".join(f"{name} = ${i}" for i, name in enumerate(cols, start=2))
            await conn.execute(
                f"UPDATE lists SET {sets + ', ' if sets else ''}updated_at = NOW() WHERE id = $1",
                list_id, *cols.values(),
            )
            if "items" in fields:
                await _replace_items(conn, list_id, row["type"], fields["items"])
        result = await _fetch_list(conn, list_id, user)
    if row["type"] == "artist" and fields.get("items"):
        background.add_task(fetch_missing_details, fields["items"])
    return result

@router.delete("/list/{list_id}", status_code=204, summary="Delete your list, an admin can delete ANY list",
               responses=NOT_LOGGED_IN | NOT_FOUND | NOT_YOURS)
async def delete_list(list_id: int, user: dict = Depends(require_user)):
    row = await get_pool().fetchrow("SELECT user_id, visibility FROM lists WHERE id = $1", list_id)
    if row is None or not _can_see(row, user):
        raise HTTPException(404, "List not found")
    if row["user_id"] != user["id"] and user["role"] != ROLE_ADMIN:
        raise HTTPException(403, "You can only delete your own lists")
    await get_pool().execute("DELETE FROM lists WHERE id = $1", list_id)