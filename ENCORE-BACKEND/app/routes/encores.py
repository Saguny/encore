from datetime import datetime
from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from pydantic import BaseModel

from app.auth import ROLE_DISABLED, require_user
from app.db import get_pool
from app.routes.artists import NOT_FOUND, fetch_missing_details
from app.routes.auth import NOT_LOGGED_IN, ErrorOut

router = APIRouter(prefix="/api")

USER_NOT_FOUND: dict[int | str, dict[str, Any]] = {404: {"model": ErrorOut, "description": "User not found"}}


# encore = favorite artist, shows up on the profile and counts a lot for discover
class EncoreOut(BaseModel):
    id: int
    name: str
    disambiguation: str | None
    image: str | None
    created_at: datetime  # when it got encored


@router.post("/artist/{artist_id}/encore", status_code=204, summary="Encore an artist",
             responses=NOT_LOGGED_IN | NOT_FOUND)
async def encore(artist_id: int, background: BackgroundTasks, user: dict = Depends(require_user)):
    exists = await get_pool().fetchval("SELECT 1 FROM artists WHERE id = $1", artist_id)
    if not exists:
        raise HTTPException(404, "Artist not found")
    await get_pool().execute(
        "INSERT INTO encores (user_id, artist_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", user["id"], artist_id,
    )
    background.add_task(fetch_missing_details, [artist_id])  # so the profile has a photo

@router.delete("/artist/{artist_id}/encore", status_code=204, summary="Take the encore back",
               responses=NOT_LOGGED_IN)
async def unencore(artist_id: int, user: dict = Depends(require_user)):
    await get_pool().execute("DELETE FROM encores WHERE user_id = $1 AND artist_id = $2", user["id"], artist_id)

@router.get("/user/{username}/encores", response_model=list[EncoreOut], summary="Someones encored artists, newest first",
            responses=NOT_LOGGED_IN | USER_NOT_FOUND)
async def list_encores(username: str, _: dict = Depends(require_user),
                       limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0)):
    user_id = await get_pool().fetchval(
        "SELECT id FROM users WHERE LOWER(username) = LOWER($1) AND role <> $2", username, ROLE_DISABLED,
    )
    if user_id is None:
        raise HTTPException(404, "User not found")
    rows = await get_pool().fetch(
        "SELECT a.id, a.name, a.disambiguation, a.images->>'medium' AS image, e.created_at "
        "FROM encores e JOIN artists a ON a.id = e.artist_id "
        "WHERE e.user_id = $1 ORDER BY e.created_at DESC LIMIT $2 OFFSET $3",
        user_id, limit, offset,
    )
    return [dict(r) for r in rows]
