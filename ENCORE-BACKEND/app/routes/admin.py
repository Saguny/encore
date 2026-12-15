from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.auth import ROLE_DISABLED, ROLE_NAMES, require_admin
from app.db import get_pool
from app.routes.auth import NOT_LOGGED_IN, ErrorOut

router = APIRouter(prefix="/api/admin")

ROLE_IDS = {name: role for role, name in ROLE_NAMES.items()}  # "admin" -> 2


class RoleBody(BaseModel):
    role: Literal["disabled", "user", "curator", "admin"]


@router.patch("/user/{username}/role", status_code=204,
              summary="Change someones role, disabled kicks them out everywhere and hides all their stuff",
              responses=NOT_LOGGED_IN | {
                  403: {"model": ErrorOut, "description": "Admins only"},
                  404: {"model": ErrorOut, "description": "User not found"},
                  422: {"model": ErrorOut, "description": "You can't change your own role"},
              })
async def set_role(username: str, body: RoleBody, admin: dict = Depends(require_admin)):
    role = ROLE_IDS[body.role]
    async with get_pool().acquire() as conn:
        async with conn.transaction():
            user_id = await conn.fetchval("SELECT id FROM users WHERE LOWER(username) = LOWER($1)", username)
            if user_id is None:
                raise HTTPException(404, "User not found")
            # otherwise the last admin can lock everyone out by accident
            if user_id == admin["id"]:
                raise HTTPException(422, "You can't change your own role")
            await conn.execute("UPDATE users SET role = $2 WHERE id = $1", user_id, role)
            if role == ROLE_DISABLED:
                await conn.execute("DELETE FROM sessions WHERE user_id = $1", user_id)
