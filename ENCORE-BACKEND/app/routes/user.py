from datetime import datetime
from typing import Literal

from asyncpg import UniqueViolationError
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from pydantic import BaseModel, EmailStr

from app.auth import (
    ROLE_ADMIN,
    ROLE_DISABLED,
    ROLE_NAMES,
    create_email_code,
    delete_other_sessions,
    hash_password,
    require_login,
    require_user,
    use_email_code,
    verify_password,
)
from app.db import get_pool
from app.mail import send_code_mail, send_email_changed_mail
from app.routes.auth import (
    NOT_LOGGED_IN, TOO_MANY_MAILS, WRONG_CODE, AccentColor, BackgroundColor, CodeBody, ErrorOut, Password, ProfileLinks,
)

router = APIRouter(prefix="/api")

WRONG_PASSWORD = {403: {"model": ErrorOut, "description": "Current password is wrong"}}


class PasswordChangeBody(BaseModel):
    current_password: str
    new_password: Password

class EmailChangeBody(BaseModel):
    new_email: EmailStr
    current_password: str


# only filled in when an admin looks at the profile
class AdminInfo(BaseModel):
    email: str
    role: Literal["disabled", "user", "admin", "curator"]
    email_verified: bool
    created_at: datetime
    last_login_at: datetime | None  # None = they never logged in
    invited_by: str | None          # username, None = registered with the dev invite code or inviter got deleted

class UserProfile(BaseModel):
    id: int
    username: str
    avatar_url: str | None
    banner_url: str | None
    bio: str | None
    country: str | None
    links: ProfileLinks
    background_color: BackgroundColor | None
    accent_color: AccentColor | None
    follower_count: int
    following_count: int
    is_following: bool  # do you follow them, always false on your own profile obv
    admin: AdminInfo | None = None


async def _check_password(user_id: int, password: str) -> None:
    password_hash = await get_pool().fetchval("SELECT password_hash FROM users WHERE id = $1", user_id)
    if not verify_password(password, password_hash):
        raise HTTPException(403, "Current password is wrong")


@router.post("/user/me/password", status_code=204, summary="Change your password (logs out your other devices)",
             responses=NOT_LOGGED_IN | WRONG_PASSWORD)
async def change_password(body: PasswordChangeBody, request: Request, user: dict = Depends(require_user)):
    await _check_password(user["id"], body.current_password)
    await get_pool().execute("UPDATE users SET password_hash = $2 WHERE id = $1", user["id"], hash_password(body.new_password))
    await delete_other_sessions(user["id"], request)


@router.post("/user/me/email", status_code=204, summary="Change your email, a code gets mailed to the new address",
             responses=NOT_LOGGED_IN | WRONG_PASSWORD | TOO_MANY_MAILS | {
                 409: {"model": ErrorOut, "description": "Email already taken"},
             })
async def change_email(body: EmailChangeBody, background: BackgroundTasks, user: dict = Depends(require_login)):
    await _check_password(user["id"], body.current_password)
    taken = await get_pool().fetchval("SELECT 1 FROM users WHERE LOWER(email) = LOWER($1)", body.new_email)
    if taken:
        raise HTTPException(409, "Email already taken")
    code = await create_email_code(user["id"], "email", new_email=body.new_email)
    if code is None:
        raise HTTPException(429, "Too many codes, try again in an hour")
    background.add_task(send_code_mail, body.new_email, user["username"], code, "email")

@router.post("/user/me/email/confirm", status_code=204, summary="Type in the code that was mailed to the new address",
             responses=NOT_LOGGED_IN | WRONG_CODE | {409: {"model": ErrorOut, "description": "Email already taken"}})
async def confirm_email(body: CodeBody, background: BackgroundTasks, user: dict = Depends(require_login)):
    row = await use_email_code(user["id"], "email", body.code)
    if row is None:
        raise HTTPException(400, "This code is wrong, expired or was already used")
    try:
        await get_pool().execute(
            "UPDATE users SET email = $2, email_verified_at = NOW() WHERE id = $1", user["id"], row["new_email"],
        )
    except UniqueViolationError:
        raise HTTPException(409, "Email already taken")
    if user["email_verified"]:
        background.add_task(send_email_changed_mail, user["email"], user["username"], row["new_email"])

@router.get("/user/{username}", response_model=UserProfile,
            summary="Someone's profile (admins also get email, role, created_at, last login and who invited them)",
            responses=NOT_LOGGED_IN | {404: {"model": ErrorOut, "description": "User not found"}})
async def get_profile(username: str, viewer: dict = Depends(require_user)):
    row = await get_pool().fetchrow(
        "SELECT u.id, u.username, u.avatar_url, u.banner_url, u.bio, u.links, u.country, "
        "       us.background_color, us.accent_color, "
        "       (SELECT COUNT(*) FROM follows f JOIN users x ON x.id = f.user_id WHERE f.target_id = u.id AND x.role <> $3) AS follower_count, "
        "       (SELECT COUNT(*) FROM follows f JOIN users x ON x.id = f.target_id WHERE f.user_id = u.id AND x.role <> $3) AS following_count, "
        "       EXISTS (SELECT 1 FROM follows f WHERE f.user_id = $2 AND f.target_id = u.id) AS is_following, "
        "       u.email, u.role, u.email_verified_at IS NOT NULL AS email_verified, u.created_at, u.last_login_at, "
        "       inviter.username AS invited_by "
        "FROM users u JOIN user_settings us ON us.user_id = u.id "
        "LEFT JOIN invite_codes ic ON ic.used_by = u.id "
        "LEFT JOIN users inviter ON inviter.id = ic.created_by "
        "WHERE LOWER(u.username) = LOWER($1)",
        username, viewer["id"], ROLE_DISABLED,
    )
    is_admin = viewer["role"] == ROLE_ADMIN
    # disabled accounts are gone for everyone except admins
    if row is None or (row["role"] == ROLE_DISABLED and not is_admin):
        raise HTTPException(404, "User not found")

    profile = dict(row)
    if is_admin:
        profile["admin"] = {**profile, "role": ROLE_NAMES[row["role"]]}
    return profile