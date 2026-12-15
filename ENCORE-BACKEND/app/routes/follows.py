from datetime import datetime
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

from app.auth import ROLE_DISABLED, require_user
from app.currency import convert_log, get_rates, user_currency
from app.db import get_pool
from app.routes.auth import NOT_LOGGED_IN, ErrorOut
from app.routes.lists import LIST_SELECT, ListSummary
from app.routes.log import LOG_SELECT, LogOut

router = APIRouter(prefix="/api")

USER_NOT_FOUND: dict[int | str, dict[str, Any]] = {404: {"model": ErrorOut, "description": "User not found"}}


class FollowUser(BaseModel):
    id: int
    username: str
    avatar_url: str | None
    country: str | None
    is_following: bool  # do YOU follow them, so the list can show a follow button

class FeedItem(BaseModel):
    kind: Literal["log", "list"]
    created_at: datetime
    log: LogOut | None = None        # filled when kind is log
    list: ListSummary | None = None  # filled when kind is list


async def _user_id(username: str) -> int:
    # disabled accounts cant be followed and dont show up anywhere, same as everywhere else
    user_id = await get_pool().fetchval(
        "SELECT id FROM users WHERE LOWER(username) = LOWER($1) AND role <> $2", username, ROLE_DISABLED,
    )
    if user_id is None:
        raise HTTPException(404, "User not found")
    return user_id


@router.post("/user/{username}/follow", status_code=204, summary="Follow someone",
             responses=NOT_LOGGED_IN | USER_NOT_FOUND | {422: {"model": ErrorOut, "description": "You can't follow yourself"}})
async def follow(username: str, user: dict = Depends(require_user)):
    target = await _user_id(username)
    if target == user["id"]:
        raise HTTPException(422, "You can't follow yourself")
    await get_pool().execute(
        "INSERT INTO follows (user_id, target_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", user["id"], target,
    )

@router.delete("/user/{username}/follow", status_code=204, summary="Unfollow someone",
               responses=NOT_LOGGED_IN | USER_NOT_FOUND)
async def unfollow(username: str, user: dict = Depends(require_user)):
    target = await _user_id(username)
    await get_pool().execute("DELETE FROM follows WHERE user_id = $1 AND target_id = $2", user["id"], target)


async def _follow_list(username: str, viewer_id: int, mine: str, theirs: str, limit: int, offset: int) -> list[dict]:
    # mine/theirs are column names and never user input so the f-string is fine here
    target = await _user_id(username)
    rows = await get_pool().fetch(
        f"SELECT u.id, u.username, u.avatar_url, u.country, "
        f"       EXISTS (SELECT 1 FROM follows me WHERE me.user_id = $2 AND me.target_id = u.id) AS is_following "
        f"FROM follows f JOIN users u ON u.id = f.{theirs} "
        f"WHERE f.{mine} = $1 AND u.role <> $3 ORDER BY f.created_at DESC LIMIT $4 OFFSET $5",
        target, viewer_id, ROLE_DISABLED, limit, offset,
    )
    return [dict(r) for r in rows]

@router.get("/user/{username}/followers", response_model=list[FollowUser], summary="Who follows this user, newest first",
            responses=NOT_LOGGED_IN | USER_NOT_FOUND)
async def followers(username: str, user: dict = Depends(require_user),
                    limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0)):
    return await _follow_list(username, user["id"], "target_id", "user_id", limit, offset)

@router.get("/user/{username}/following", response_model=list[FollowUser], summary="Who this user follows, newest first",
            responses=NOT_LOGGED_IN | USER_NOT_FOUND)
async def following(username: str, user: dict = Depends(require_user),
                    limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0)):
    return await _follow_list(username, user["id"], "user_id", "target_id", limit, offset)


# search, this file gets included before user.py in main.py or /user/search would be treated as a username

@router.get("/user/search", response_model=list[FollowUser], summary="Find users by name, exact matches first",
            responses=NOT_LOGGED_IN)
async def search_users(
    user: dict = Depends(require_user),
    q: str = Query(min_length=1, max_length=50),
    country: str | None = Query(None, pattern=r"^([A-Za-z]{2})?$", description="Only users from this country, ISO like DE"),
    limit: int = Query(20, ge=1, le=50),
):
    q = q.strip()
    pattern = "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
    rows = await get_pool().fetch(
        "SELECT u.id, u.username, u.avatar_url, u.country, "
        "       EXISTS (SELECT 1 FROM follows f WHERE f.user_id = $2 AND f.target_id = u.id) AS is_following "
        "FROM users u WHERE u.username ILIKE $1 AND u.role <> $3 AND ($4::text IS NULL OR u.country = $4) "
        "ORDER BY LOWER(u.username) = LOWER($5) DESC, u.username ILIKE $6 DESC, similarity(u.username, $5) DESC, u.username "
        "LIMIT $7",
        pattern, user["id"], ROLE_DISABLED, country.upper() if country else None, q, pattern[1:], limit,
    )
    return [dict(r) for r in rows]


# feed

# newest logs and public lists of everyone you follow, mixed and sorted by when they were created
# people who got disabled after you followed them are left out, same as everywhere else
FEED_IDS = """
WITH followed AS (
    SELECT f.target_id FROM follows f JOIN users u ON u.id = f.target_id
    WHERE f.user_id = $1 AND u.role <> $2
)
SELECT kind, id, created_at FROM (
    SELECT 'log' AS kind, l.id, l.created_at FROM logs l
    WHERE l.user_id IN (SELECT target_id FROM followed)
    UNION ALL
    SELECT 'list', li.id, li.created_at FROM lists li
    WHERE li.user_id IN (SELECT target_id FROM followed) AND li.visibility = 'public'
) feed
WHERE kind = ANY($3::text[])
ORDER BY created_at DESC, id DESC
LIMIT $4 OFFSET $5
"""

@router.get("/feed", response_model=list[FeedItem], summary="Newest logs and public lists of people you follow",
            responses=NOT_LOGGED_IN)
async def feed(
    user: dict = Depends(require_user),
    type_: Literal["log", "list"] | None = Query(None, alias="type", description="Only logs or only lists"),
    limit: int = Query(6, ge=1, le=50),
    offset: int = Query(0, ge=0),
):
    kinds = [type_] if type_ else ["log", "list"]
    pool = get_pool()
    rows = await pool.fetch(FEED_IDS, user["id"], ROLE_DISABLED, kinds, limit, offset)

    # two queries for the details instead of one per item
    log_ids = [r["id"] for r in rows if r["kind"] == "log"]
    list_ids = [r["id"] for r in rows if r["kind"] == "list"]
    logs, lists = {}, {}
    if log_ids:
        rates = await get_rates()
        cur = user_currency(user, rates)
        for r in await pool.fetch(LOG_SELECT + " WHERE l.id = ANY($1::int[])", log_ids):
            logs[r["id"]] = convert_log(dict(r), cur, rates)
    if list_ids:
        for r in await pool.fetch(LIST_SELECT + " WHERE li.id = ANY($1::int[])", list_ids):
            lists[r["id"]] = dict(r)

    return [
        {"kind": r["kind"], "created_at": r["created_at"],
         "log": logs.get(r["id"]) if r["kind"] == "log" else None,
         "list": lists.get(r["id"]) if r["kind"] == "list" else None}
        for r in rows
    ]


@router.get("/feed/shows", response_model=list[LogOut], summary="PPPPPast or upcoming shows of people you follow #warper",
            responses=NOT_LOGGED_IN)
async def feed_shows(
    user: dict = Depends(require_user),
    when: Literal["past", "upcoming"] = Query("upcoming", description="past or upcoming"),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    if when == "past":
        date_filter = "COALESCE(l.date_end, l.date_start) < CURRENT_DATE"
        order = "l.date_start DESC, l.id DESC"
    else:
        date_filter = "COALESCE(l.date_end, l.date_start) >= CURRENT_DATE"
        order = "l.date_start, l.id"

    rows = await get_pool().fetch(
        LOG_SELECT
        + " WHERE l.user_id IN (SELECT target_id FROM follows WHERE user_id = $1) AND u.role <> $2 AND "
        + date_filter + " ORDER BY " + order + " LIMIT $3 OFFSET $4",
        user["id"], ROLE_DISABLED, limit, offset,
    )
    rates = await get_rates()
    cur = user_currency(user, rates)
    return [convert_log(dict(r), cur, rates) for r in rows]
