from datetime import datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, StringConstraints

from app.auth import ROLE_ADMIN, ROLE_DISABLED, require_user
from app.db import get_pool
from app.routes.auth import NOT_LOGGED_IN, ErrorOut

router = APIRouter(prefix="/api")

LOG_NOT_FOUND: dict[int | str, dict[str, Any]] = {404: {"model": ErrorOut, "description": "Log not found"}}


class CommentBody(BaseModel):
    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]

class CommentUser(BaseModel):
    id: int
    username: str
    avatar_url: str | None

class CommentOut(BaseModel):
    id: int
    body: str
    user: CommentUser
    created_at: datetime


COMMENT_SELECT = """
SELECT c.id, c.body, c.created_at,
       json_build_object('id', u.id, 'username', u.username, 'avatar_url', u.avatar_url) AS "user"
FROM log_comments c JOIN users u ON u.id = c.user_id
"""

async def _check_log(log_id: int) -> None:
    # logs of disabled users are gone, so are their comment sections
    exists = await get_pool().fetchval(
        "SELECT 1 FROM logs l JOIN users u ON u.id = l.user_id WHERE l.id = $1 AND u.role <> $2", log_id, ROLE_DISABLED,
    )
    if not exists:
        raise HTTPException(404, "Log not found")


@router.get("/log/{log_id}/comments", response_model=list[CommentOut], summary="Comments under a log, oldest first",
            responses=NOT_LOGGED_IN | LOG_NOT_FOUND)
async def list_comments(log_id: int, _: dict = Depends(require_user),
                        limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0)):
    await _check_log(log_id)
    # comments of disabled users are hidden, comment_count in the log does the same
    rows = await get_pool().fetch(
        COMMENT_SELECT + " WHERE c.log_id = $1 AND u.role <> $2 ORDER BY c.created_at, c.id LIMIT $3 OFFSET $4",
        log_id, ROLE_DISABLED, limit, offset,
    )
    return [dict(r) for r in rows]

@router.post("/log/{log_id}/comments", status_code=201, response_model=CommentOut, summary="Write a comment (max 500 characters)",
             responses=NOT_LOGGED_IN | LOG_NOT_FOUND)
async def create_comment(log_id: int, body: CommentBody, user: dict = Depends(require_user)):
    await _check_log(log_id)
    comment_id = await get_pool().fetchval(
        "INSERT INTO log_comments (log_id, user_id, body) VALUES ($1, $2, $3) RETURNING id", log_id, user["id"], body.body,
    )
    return dict(await get_pool().fetchrow(COMMENT_SELECT + " WHERE c.id = $1", comment_id))

@router.delete("/comment/{comment_id}", status_code=204,
               summary="Delete a comment, works for whoever wrote it, the owner of the log and admins",
               responses=NOT_LOGGED_IN | {
                   403: {"model": ErrorOut, "description": "Not your comment"},
                   404: {"model": ErrorOut, "description": "Comment not found"},
               })
async def delete_comment(comment_id: int, user: dict = Depends(require_user)):
    row = await get_pool().fetchrow(
        "SELECT c.user_id, l.user_id AS log_owner FROM log_comments c JOIN logs l ON l.id = c.log_id WHERE c.id = $1",
        comment_id,
    )
    if row is None:
        raise HTTPException(404, "Comment not found")
    # you can clean up comments under your own log too, otherwise trolls stay forever
    if user["id"] not in (row["user_id"], row["log_owner"]) and user["role"] != ROLE_ADMIN:
        raise HTTPException(403, "You can only delete your own comments or comments under your logs")
    await get_pool().execute("DELETE FROM log_comments WHERE id = $1", comment_id)
