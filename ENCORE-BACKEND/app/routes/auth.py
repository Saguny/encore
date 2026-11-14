import secrets

from asyncpg import UniqueViolationError
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, EmailStr, Field, field_validator, StringConstraints
from typing import Any, Literal, Annotated

from app.auth import (
    ROLE_DISABLED,
    create_session,
    delete_all_sessions,
    delete_session,
    hash_password,
    require_user,
    verify_password,
    ROLE_NAMES,
)
from app.db import get_pool
from app.currency import BASE_CURRENCY, get_rates

router = APIRouter(prefix="/api")


# colors
BackgroundColor = Literal["midnight-blue", "forest-green", "oxblood-red", "pure-black"]
AccentColor = Literal["magenta", "lavender", "cyan", "gold", "lime", "white"]
Currency = Annotated[str, StringConstraints(strip_whitespace=True, to_upper=True, pattern=r"^[A-Za-z]{3}$")]  # checked against GET /api/currencies

# pydantic checks the json body before route runs and answers 422 if it doesnt fit
class RegisterBody(BaseModel):
    username: str = Field(min_length=3, max_length=20, pattern=r"^[A-Za-z0-9_.-]+$")
    email: EmailStr
    password: str = Field(min_length=8, max_length=200)
    invite_code: str
    currency: Currency = BASE_CURRENCY

class LoginBody(BaseModel):
    login: str = Field(description="Username or E-Mail")  # username or email
    password: str


LinkUrl = Annotated[str, Field(max_length=500, pattern=r"^https?://")] # regex my beloved

class ProfileLinks(BaseModel):
    spotify: LinkUrl | None = None
    appleMusic: LinkUrl | None = None
    rateYourMusic: LinkUrl | None = None
    lastFm: LinkUrl | None = None
    soundCloud: LinkUrl | None = None
    bandcamp: LinkUrl | None = None
    albumOfTheYear: LinkUrl | None = None

class ProfileBody(BaseModel):
    background_color: BackgroundColor | None = None
    accent_color: AccentColor | None = None
    avatar_url: str | None = Field(default=None, max_length=500, pattern=r"^https?://")
    banner_url: str | None = Field(default=None, max_length=500, pattern=r"^https?://")
    bio: str | None = Field(default=None, max_length=150)
    links: ProfileLinks = ProfileLinks()
    currency: Currency | None = None

SETTINGS_FIELDS = {"background_color", "accent_color", "currency"}

class UserShort(BaseModel):
    id: int
    username: str

class UserMe(UserShort):
    email: EmailStr
    role: Literal["user", "admin", "curator"]
    avatar_url: str | None
    banner_url: str | None
    background_color: BackgroundColor | None
    accent_color: AccentColor | None
    bio: str | None
    links: ProfileLinks
    currency: str

    @field_validator("role", mode="before")
    @classmethod
    def role_to_name(cls, role: int) -> str:
        return ROLE_NAMES[role]


class InviteOut(BaseModel):
    code: str

class ErrorOut(BaseModel):
    detail: str


NOT_LOGGED_IN: dict[int | str, dict[str, Any]] = {401: {"model": ErrorOut, "description": "Not logged in"}}


@router.post("/auth/register", status_code=201, response_model=UserShort, summary="Create an Account and log in", responses={
    400: {"model": ErrorOut, "description": "Invalid or already used invite code"},
    409: {"model": ErrorOut, "description": "Username or email already taken"},
})
async def register(body: RegisterBody, response: Response):
    if body.currency not in await get_rates():
        raise HTTPException(422, "Unsupported currency, see GET /api/currencies")

    # hash before opening transaction hash is slow on purpose why? its a feature i swear
    password_hash = hash_password(body.password)

    async with get_pool().acquire() as conn:
        async with conn.transaction():
            # FOR UPDATE locks the row so two people cant use the same code at the same time
            invite = await conn.fetchrow(
                "SELECT code FROM invite_codes WHERE code = $1 AND used_by IS NULL FOR UPDATE",
                body.invite_code,
            )
            if invite is None:
                raise HTTPException(400, "Invalid or already used invite code")

            try:
                user_id = await conn.fetchval(
                    "INSERT INTO users (username, email, password_hash) VALUES ($1, $2, $3) RETURNING id",
                    body.username, body.email, password_hash,
                )
            except UniqueViolationError:
                raise HTTPException(409, "Username or email already taken")
            
            await conn.execute(
                "INSERT INTO user_settings (user_id, currency) VALUES ($1, $2)",
                user_id, body.currency,
            )

            await conn.execute(
                "UPDATE invite_codes SET used_by = $1, used_at = NOW() WHERE code = $2",
                user_id, body.invite_code,
            )

    await create_session(response, user_id)
    return {"id": user_id, "username": body.username}

@router.post("/auth/login", response_model=UserShort, summary="Log in with username or email", responses={
    401: {"model": ErrorOut, "description": "Wrong username/email or password"},
    403: {"model": ErrorOut, "description": "Account disabled"},
})
async def login(body: LoginBody, response: Response):
    # usernames cant contain "@" so an "@" means it's an email > sagun vs s@gun
    if "@" in body.login:
        query = "SELECT id, username, password_hash, role FROM users WHERE LOWER(email) = LOWER($1)"
    else:
        query = "SELECT id, username, password_hash, role FROM users WHERE LOWER(username) = LOWER($1)"
    user = await get_pool().fetchrow(query, body.login)

    # same error for "no such user" and "wrong password" so nobody can probe which usernames exist because people like to hack rare account names
    if user is None or not verify_password(body.password, user["password_hash"]):
        raise HTTPException(401, "Wrong username/email or password")
    if user["role"] == ROLE_DISABLED:
        raise HTTPException(403, "Account disabled")

    await create_session(response, user["id"])
    return {"id": user["id"], "username": user["username"]}

@router.post("/auth/logout", status_code=204, summary="Log out on this device")
async def logout(request: Request, response: Response):
    await delete_session(request, response)

@router.post("/auth/logout-all", status_code=204, summary="Log out on all devices", responses=NOT_LOGGED_IN)
async def logout_all(response: Response, user: dict = Depends(require_user)):
    await delete_all_sessions(user["id"], response)

@router.get("/user/me", response_model=UserMe, summary="Get the logged in user", responses=NOT_LOGGED_IN)
async def me(user: dict = Depends(require_user)):
    return user

@router.patch("/user/me", response_model=UserMe, summary="Change your profile and settings", responses=NOT_LOGGED_IN)
async def update_me(body: ProfileBody, user: dict = Depends(require_user)):
    fields = body.model_dump(exclude_unset=True)
    if not fields:
        return user
    if "currency" in fields and fields["currency"] not in await get_rates():
        raise HTTPException(422, "Unsupported currency, see GET /api/currencies")

    # the frontend sends everything in one body, we split it into the two tables
    profile = {k: v for k, v in fields.items() if k not in SETTINGS_FIELDS}
    settings = {k: v for k, v in fields.items() if k in SETTINGS_FIELDS}

    async with get_pool().acquire() as conn:
        async with conn.transaction():
            for table, key, values in (("users", "id", profile), ("user_settings", "user_id", settings)):
                if values:
                    columns = ", ".join(f"{name} = ${i}" for i, name in enumerate(values, start=2))
                    await conn.execute(f"UPDATE {table} SET {columns} WHERE {key} = $1", user["id"], *values.values())
    return {**user, **fields}

@router.get("/currencies", response_model=list[str], summary="Currencies a user can pick (ECB reference rates)")
async def currencies():
    return sorted(await get_rates())

@router.post("/invite", status_code=201, summary="Create an invite code", response_model=InviteOut, responses=NOT_LOGGED_IN)
async def create_invite(user: dict = Depends(require_user)):
    code = secrets.token_urlsafe(9)  # random 12 characters
    await get_pool().execute(
        "INSERT INTO invite_codes (code, created_by) VALUES ($1, $2)",
        code, user["id"],
    )
    return {"code": code}