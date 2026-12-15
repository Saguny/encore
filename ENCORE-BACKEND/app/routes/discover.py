from typing import Literal

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel

from app import discover
from app.auth import require_user
from app.db import get_pool
from app.routes.artists import NOT_FOUND, fetch_missing_details
from app.routes.auth import NOT_LOGGED_IN

router = APIRouter(prefix="/api")


class DiscoverArtist(BaseModel):
    id: int
    name: str
    type: str | None
    country: str | None
    disambiguation: str | None
    image: str | None  # can be None for a bit, photos get fetched after the first time you see them
    genres: list[str]

class Because(BaseModel):
    id: int
    name: str

class DiscoverItem(BaseModel):
    artist: DiscoverArtist
    because: Because  # "because you saw ..."

class DiscoverOut(BaseModel):
    # no_taste = nothing logged, encored or listed yet -> "We don't know your taste yet, start logging :)"
    # pending  = you have artists but we're still looking for similar ones, takes about a minute
    # ok       = items is filled
    status: Literal["ok", "pending", "no_taste"]
    items: list[DiscoverItem]


RECOMMENDATIONS = """
SELECT json_build_object('id', a.id, 'name', a.name, 'type', a.type, 'country', a.country,
                         'disambiguation', a.disambiguation, 'image', a.images->>'medium', 'genres', a.genres) AS artist,
       json_build_object('id', b.id, 'name', b.name) AS because,
       a.id AS artist_id, a.details_at IS NULL AS needs_details
FROM recommendations r
JOIN artists a ON a.id = r.artist_id
JOIN artists b ON b.id = r.because_id
WHERE r.user_id = $1
ORDER BY r.position
"""

async def _discover(user_id: int, background: BackgroundTasks, force: bool) -> dict:
    weights = await discover.seed_weights(user_id)
    if not weights:
        return {"status": "no_taste", "items": []}
    if not any(w["has_similar"] for w in weights):
        return {"status": "pending", "items": []}

    if force or await discover.needs_reroll(user_id):
        await discover.reroll(user_id)

    rows = await get_pool().fetch(RECOMMENDATIONS, user_id)
    # photos and genres for the ones we only know by name, runs after the response is sent
    if missing := [r["artist_id"] for r in rows if r["needs_details"]]:
        background.add_task(fetch_missing_details, missing)
    return {"status": "ok", "items": [{"artist": r["artist"], "because": r["because"]} for r in rows]}


@router.get("/discover", response_model=DiscoverOut, summary="Artists you might like, changes once a day",
            responses=NOT_LOGGED_IN)
async def get_discover(background: BackgroundTasks, user: dict = Depends(require_user)):
    return await _discover(user["id"], background, force=False)

@router.post("/discover/refresh", response_model=DiscoverOut, summary="Roll new recommendations right now",
             responses=NOT_LOGGED_IN)
async def refresh_discover(background: BackgroundTasks, user: dict = Depends(require_user)):
    return await _discover(user["id"], background, force=True)

@router.post("/discover/{artist_id}/dismiss", status_code=204, summary="Not interested, never show this artist again",
             responses=NOT_LOGGED_IN | NOT_FOUND)
async def dismiss(artist_id: int, user: dict = Depends(require_user)):
    pool = get_pool()
    if not await pool.fetchval("SELECT 1 FROM artists WHERE id = $1", artist_id):
        raise HTTPException(404, "Artist not found")
    await pool.execute(
        "INSERT INTO discover_dismissed (user_id, artist_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", user["id"], artist_id,
    )
    await pool.execute("DELETE FROM recommendations WHERE user_id = $1 AND artist_id = $2", user["id"], artist_id)
