import secrets

from asyncpg import UniqueViolationError
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response
from pydantic import AfterValidator, BaseModel, EmailStr, Field, field_validator, StringConstraints
from typing import Any, Literal, Annotated

from app.auth import (
    ROLE_DISABLED,
    REQUIRE_EMAIL_VERIFY,
    create_email_code,
    create_session,
    delete_all_sessions,
    delete_session,
    hash_password,
    require_login,
    require_user,
    use_email_code,
    verify_password,
    ROLE_NAMES,
)

from app.db import get_pool
from app.currency import BASE_CURRENCY, get_rates
from app.mail import send_code_mail

router = APIRouter(prefix="/api")


# colors are just names from the frontend, they get renamed all the time so we only check that it looks like a name
# unknown or old names fall back to a default in the frontend anyway
ColorName = Annotated[str, StringConstraints(strip_whitespace=True, max_length=40, pattern=r"^[a-z]+(-[a-z]+)*$")]
BackgroundColor = ColorName
AccentColor = ColorName
Currency = Annotated[str, StringConstraints(strip_whitespace=True, to_upper=True, pattern=r"^[A-Za-z]{3}$")]  # checked against GET /api/currencies
DecimalSeparator = Literal["comma", "point"]
TimeFormat = Literal["12h", "24h"]
Password = Annotated[str, Field(min_length=8, max_length=200)]
Code = Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^[0-9]{6}$")]
Country = Annotated[str, StringConstraints(strip_whitespace=True, to_upper=True, pattern=r"^[A-Za-z]{2}$")]  # ISO like DE

RESERVED_USERNAMES = {"me", "search"}

def _not_reserved(name: str) -> str:
    if name.lower() in RESERVED_USERNAMES:
        raise ValueError("this username is reserved")
    return name

Username = Annotated[str, Field(min_length=3, max_length=20, pattern=r"^[A-Za-z0-9_.-]+$"), AfterValidator(_not_reserved)]

# pydantic checks the json body before route runs and answers 422 if it doesnt fit
class RegisterBody(BaseModel):
    username: Username
    email: EmailStr
    password: Password
    invite_code: str
    currency: Currency = BASE_CURRENCY

class LoginBody(BaseModel):
    login: str = Field(description="Username or E-Mail")  # username or email
    password: str

class ForgotPasswordBody(BaseModel):
    email: EmailStr

class ResetPasswordBody(BaseModel):
    email: EmailStr
    code: Code
    new_password: Password

class CodeBody(BaseModel):
    code: Code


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
    username: Username | None = None
    background_color: BackgroundColor | None = None
    accent_color: AccentColor | None = None
    avatar_url: str | None = Field(default=None, max_length=500, pattern=r"^https?://")
    banner_url: str | None = Field(default=None, max_length=500, pattern=r"^https?://")
    bio: str | None = Field(default=None, max_length=150)
    country: Country | None = None  # null removes it
    links: ProfileLinks = ProfileLinks()
    currency: Currency | None = None
    decimal_separator: DecimalSeparator | None = None
    time_format: TimeFormat | None = None

    @field_validator("username", "currency", "decimal_separator", "time_format", "links")
    @classmethod
    def not_null(cls, v):
        if v is None:
            raise ValueError("can't be null, leave the field out instead")
        return v

SETTINGS_FIELDS = {"background_color", "accent_color", "currency", "decimal_separator", "time_format"}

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
    country: str | None
    links: ProfileLinks
    email_verified: bool
    currency: str
    decimal_separator: DecimalSeparator
    time_format: TimeFormat

    @field_validator("role", mode="before")
    @classmethod
    def role_to_name(cls, role: int) -> str:
        return ROLE_NAMES[role]


class InviteOut(BaseModel):
    code: str

class ErrorOut(BaseModel):
    detail: str


NOT_LOGGED_IN: dict[int | str, dict[str, Any]] = {401: {"model": ErrorOut, "description": "Not logged in"}}
WRONG_CODE: dict[int | str, dict[str, Any]] = {400: {"model": ErrorOut, "description": "Code is wrong, expired or was already used"}}
# 10 wrong passwords for one username/email in 15 minutes and that login is blocked for a bit
LOGIN_MAX_FAILURES = 10
LOGIN_WINDOW_MINUTES = 15

TOO_MANY_MAILS: dict[int | str, dict[str, Any]] = {429: {"model": ErrorOut, "description": "Already 3 codes in the last hour"}}


@router.post("/auth/register", status_code=201, response_model=UserShort, summary="Create an Account, log in and mail a code to verify the email", responses={
    400: {"model": ErrorOut, "description": "Invalid or already used invite code"},
    409: {"model": ErrorOut, "description": "Username or email already taken"},
})
async def register(body: RegisterBody, response: Response, background: BackgroundTasks):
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
                    "INSERT INTO users (username, email, password_hash, email_verified_at) "
                    "VALUES ($1, $2, $3, CASE WHEN $4::bool THEN NULL ELSE NOW() END) RETURNING id",
                    body.username, body.email, password_hash, REQUIRE_EMAIL_VERIFY,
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
    if REQUIRE_EMAIL_VERIFY:
        code = await create_email_code(user_id, "verify")
        background.add_task(send_code_mail, body.email, body.username, code, "verify")
    return {"id": user_id, "username": body.username}

@router.post("/auth/login", response_model=UserShort, summary="Log in with username or email", responses={
    401: {"model": ErrorOut, "description": "Wrong username/email or password"},
    403: {"model": ErrorOut, "description": "Account disabled"},
    429: {"model": ErrorOut, "description": "Too many wrong passwords, try again in 15 minutes"},
})
async def login(body: LoginBody, response: Response):
    pool = get_pool()
    # usernames cant contain "@" so an "@" means it's an email > sagun vs s@gun
    if "@" in body.login:
        query = "SELECT id, username, password_hash, role FROM users WHERE LOWER(email) = LOWER($1)"
    else:
        query = "SELECT id, username, password_hash, role FROM users WHERE LOWER(username) = LOWER($1)"
    user = await pool.fetchrow(query, body.login)

    # wrong passwords are counted per account so username and email share one limit, and not per ip because behind docker
    # every request comes from the same ip. logins that dont exist get counted too so a 429 doesnt tell you if an account is real
    login_key = f"user:{user['id']}" if user else body.login.strip().lower()
    await pool.execute("DELETE FROM login_failures WHERE at < NOW() - make_interval(mins => $1)", LOGIN_WINDOW_MINUTES)
    failures = await pool.fetchval("SELECT COUNT(*) FROM login_failures WHERE login = $1", login_key)
    if failures >= LOGIN_MAX_FAILURES:
        raise HTTPException(429, "Too many wrong passwords, try again in 15 minutes")

    # same error for "no such user" and "wrong password" so nobody can probe which usernames exist because people like to hack rare account names
    if user is None or not verify_password(body.password, user["password_hash"]):
        await pool.execute("INSERT INTO login_failures (login) VALUES ($1)", login_key)
        raise HTTPException(401, "Wrong username/email or password")
    if user["role"] == ROLE_DISABLED:
        raise HTTPException(403, "Account disabled")

    await pool.execute("DELETE FROM login_failures WHERE login = $1", login_key)
    await create_session(response, user["id"])
    return {"id": user["id"], "username": user["username"]}

@router.post("/auth/verify-email", status_code=204, summary="Type in the code from the register mail",
             responses=NOT_LOGGED_IN | WRONG_CODE)
async def verify_email(body: CodeBody, user: dict = Depends(require_login)):
    if user["email_verified"]:
        return
    if await use_email_code(user["id"], "verify", body.code) is None:
        raise HTTPException(400, "This code is wrong, expired or was already used")
    await get_pool().execute("UPDATE users SET email_verified_at = NOW() WHERE id = $1", user["id"])

@router.post("/auth/verify-email/resend", status_code=204, summary="Mail a new verify code, old one obv stops working",
             responses=NOT_LOGGED_IN | TOO_MANY_MAILS)
async def resend_verify_code(background: BackgroundTasks, user: dict = Depends(require_login)):
    if user["email_verified"]:
        return
    code = await create_email_code(user["id"], "verify")
    if code is None:
        raise HTTPException(429, "Too many codes, try again in an hour")
    background.add_task(send_code_mail, user["email"], user["username"], code, "verify")

@router.post("/auth/forgot-password", status_code=204, summary="Mail a code to set a new password")
async def forgot_password(body: ForgotPasswordBody, background: BackgroundTasks):
    user = await get_pool().fetchrow(
        "SELECT id, username, email FROM users WHERE LOWER(email) = LOWER($1) AND role <> $2",
        body.email, ROLE_DISABLED,
    )
    if user is None:
        return
    code = await create_email_code(user["id"], "reset")
    if code:
        background.add_task(send_code_mail, user["email"], user["username"], code, "reset")

@router.post("/auth/reset-password", status_code=204, summary="Set a new password with the code from the mail",
             responses=WRONG_CODE)
async def reset_password(body: ResetPasswordBody):
    password_hash = hash_password(body.new_password)
    user_id = await get_pool().fetchval(
        "SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND role <> $2", body.email, ROLE_DISABLED,
    )
    if user_id is None or await use_email_code(user_id, "reset", body.code) is None:
        raise HTTPException(400, "This code is wrong, expired or was already used")
    async with get_pool().acquire() as conn:
        async with conn.transaction():
            await conn.execute(
                "UPDATE users SET password_hash = $2, email_verified_at = COALESCE(email_verified_at, NOW()) WHERE id = $1",
                user_id, password_hash,
            )
            await conn.execute("DELETE FROM sessions WHERE user_id = $1", user_id)
            # new password so the wrong guesses from before dont block you anymore
            await conn.execute("DELETE FROM login_failures WHERE login = $1", f"user:{user_id}")

@router.post("/auth/logout", status_code=204, summary="Log out on this device")
async def logout(request: Request, response: Response):
    await delete_session(request, response)

@router.post("/auth/logout-all", status_code=204, summary="Log out on all devices", responses=NOT_LOGGED_IN)
async def logout_all(response: Response, user: dict = Depends(require_login)):
    await delete_all_sessions(user["id"], response)

@router.get("/user/me", response_model=UserMe, summary="Get the logged in user (also works before the email is verified)", responses=NOT_LOGGED_IN)
async def me(user: dict = Depends(require_login)):
    return user

@router.patch("/user/me", response_model=UserMe, summary="Change your profile and settings", responses=NOT_LOGGED_IN | {
    409: {"model": ErrorOut, "description": "Username already taken"},
})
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
                    try:
                        await conn.execute(f"UPDATE {table} SET {columns} WHERE {key} = $1", user["id"], *values.values())
                    except UniqueViolationError:
                        raise HTTPException(409, "Username already taken")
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
