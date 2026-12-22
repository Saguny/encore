import hashlib 
import os
import secrets

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import Depends, HTTPException, Request, Response
from fastapi.security import APIKeyCookie

from app.db import get_pool

ROLE_DISABLED = 0
ROLE_USER = 1
ROLE_ADMIN = 2
ROLE_CURATOR = 3 
ROLE_NAMES = {ROLE_DISABLED: "disabled", ROLE_USER: "user", ROLE_ADMIN: "admin", ROLE_CURATOR: "curator"}

SESSION_COOKIE = "encore_session"
SESSION_DAYS = 30
CODE_MINUTES = 15
CODE_MAILS_PER_HOUR = 3
CODE_MAX_ATTEMPTS = 5
REQUIRE_EMAIL_VERIFY = os.environ.get("REQUIRE_EMAIL_VERIFY", "true").lower() == "true"

_cookie_scheme = APIKeyCookie(name=SESSION_COOKIE, auto_error=False)

_hasher = PasswordHasher()

# passwords

def  hash_password(password: str) -> str:
    return _hasher.hash(password)

def verify_password(password: str, password_hash: str) -> bool:
    try:
        return _hasher.verify(password_hash, password)
    except VerifyMismatchError:
        return False

# sessions

# the token is 256 random bits so fast hashing is enough here and pwds need slow argon2 because ppl choose guessable ones
def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()

async def create_session(response: Response, user_id: int) -> None:
    token = secrets.token_urlsafe(32)
    pool = get_pool()
    # here we throw away expired sessions
    await pool.execute("DELETE FROM sessions WHERE expires_at < NOW()")
    await pool.execute(
        "INSERT INTO sessions (token_hash, user_id, expires_at) "
        "VALUES ($1, $2, NOW() + make_interval(days => $3))",
        _hash_token(token), user_id, SESSION_DAYS,
    )
    await pool.execute("UPDATE users SET last_login_at = NOW() WHERE id = $1", user_id)
    # httponly so an xss bug cant steal it 
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=SESSION_DAYS * 24 * 3600,
        httponly=True,
        samesite="lax",
        secure=os.environ.get("ENV") == "production",
    )

async def delete_session(request: Request, response: Response) -> None:
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        await get_pool().execute("DELETE FROM sessions WHERE token_hash = $1", _hash_token(token))
    response.delete_cookie(SESSION_COOKIE)

async def delete_all_sessions(user_id: int, response: Response) -> None:
    await get_pool().execute("DELETE FROM sessions WHERE user_id = $1", user_id)
    response.delete_cookie(SESSION_COOKIE)



# after a password change every other devices gets insta logged out
async def delete_other_sessions(user_id: int, request: Request) -> None:
    token = request.cookies.get(SESSION_COOKIE, "")
    await get_pool().execute(
        "DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2",
        user_id, _hash_token(token),
    )

async def create_email_code(user_id: int, purpose: str, new_email: str | None = None) -> str | None:
    async with get_pool().acquire() as conn:
        async with conn.transaction():
            recent = await conn.fetchval(
                "SELECT COUNT(*) FROM email_codes WHERE user_id = $1 AND purpose = $2 AND created_at > NOW() - INTERVAL '1 hour'",
                user_id, purpose,
            )
            if recent >= CODE_MAILS_PER_HOUR:
                return None
            code = f"{secrets.randbelow(10**6):06d}" # 000000 to 999999
            await conn.execute(
                "UPDATE email_codes SET used_at = NOW() WHERE user_id = $1 AND purpose = $2 AND used_at IS NULL",
                user_id, purpose,
            )
            await conn.execute(
                "DELETE FROM email_codes WHERE expires_at < NOW() - INTERVAL '1 day'",
            )
            await conn.execute(
                "INSERT INTO email_codes (user_id, purpose, code_hash, new_email, expires_at) "
                "VALUES ($1, $2, $3, $4, NOW() + make_interval(mins=>$5))",
                user_id, purpose, _hash_token(code), new_email, CODE_MINUTES,
            )
    return code

async def use_email_code(user_id: int, purpose: str, code: str) -> dict | None:
    async with get_pool().acquire() as conn:
        async with conn.transaction():
            row = await conn.fetchrow(
                "SELECT id, code_hash, new_email FROM email_codes "
                "WHERE user_id = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > NOW() "
                "ORDER BY created_at DESC LIMIT 1 FOR UPDATE",
                user_id, purpose,
            )
            if row is None:
                return None
            if not secrets.compare_digest(row["code_hash"], _hash_token(code)):
                await conn.execute(
                    "UPDATE email_codes SET attempts = attempts + 1, "
                    "used_at = CASE WHEN attempts + 1 >= $2 THEN NOW() END WHERE id = $1",
                    row["id"], CODE_MAX_ATTEMPTS,
                )
                return None
            await conn.execute(
                "UPDATE email_codes SET used_at = NOW() WHERE id = $1",
                row["id"],
            )
            return dict(row)

# dependencies

async def require_login(request: Request, _cookie: str | None = Depends(_cookie_scheme)) -> dict:
    token = request.cookies.get(SESSION_COOKIE)
    if token is None:
        raise HTTPException(401, "Not logged in")

    user = await get_pool().fetchrow(
        "SELECT u.id, u.username, u.email, u.role, u.avatar_url, u.banner_url, u.bio, u.links, u.country, "
        "       u.email_verified_at IS NOT NULL AS email_verified, "
        "       us.background_color, us.accent_color, us.currency, us.decimal_separator, us.time_format " 
        "FROM sessions s JOIN users u ON u.id = s.user_id "
        "JOIN user_settings us ON us.user_id = u.id "
        "WHERE s.token_hash = $1 AND s.expires_at > NOW() AND u.role <> $2",
        _hash_token(token), ROLE_DISABLED,
    )
    if user is None:
        raise HTTPException(401, "Not logged in")
    user = dict(user)
    if not REQUIRE_EMAIL_VERIFY:
        user["email_verified"] = True
    return user

async def require_user(user: dict = Depends(require_login)) -> dict:
    if not user["email_verified"]:
        raise HTTPException(403, "Email not verified")
    return user

async def require_admin(user: dict = Depends(require_user)) -> dict:
    if user["role"] != ROLE_ADMIN:
        raise HTTPException(403, "Admins only")
    return user