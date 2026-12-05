from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

from app.auth import ROLE_DISABLED, require_user
from app.db import get_pool
from app.routes.auth import NOT_LOGGED_IN, ErrorOut

router = APIRouter(prefix="/api")

USER_NOT_FOUND: dict[int | str, dict[str, Any]] = {404: {"model": ErrorOut, "description": "User not found"}}


class FollowUser(BaseModel):
    id: int
    username: str
    avatar_url: str | None
    country: str | None
    is_following: bool  # do YOU follow them, so the list can show a follow button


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
