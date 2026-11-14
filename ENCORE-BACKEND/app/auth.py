import hashlib 
import os
import secrets

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import Depends, HTTPException, Request, Response
from fastapi.security import APIKeyCookie

from app.db import get_pool

ROLE_DISABLED=0
ROLE_USER=1
ROLE_ADMIN=2
ROLE_CURATOR=3 
ROLE_NAMES = {ROLE_USER: "user", ROLE_ADMIN: "admin", ROLE_CURATOR: "curator"}

SESSION_COOKIE="encore_session"
SESSION_DAYS=30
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

# dependencies

# in a route use as "user: dict = Depends(reauire_user)" to require a login and disabled users and expired sessions are filtered out in the query
async def require_user(request: Request, _cookie: str | None = Depends(_cookie_scheme)) -> dict:
    token = request.cookies.get(SESSION_COOKIE)
    if token is None:
        raise HTTPException(401, "Not logged in")

    user = await get_pool().fetchrow(
        "SELECT u.id, u.username, u.email, u.role, u.avatar_url, u.banner_url, u.bio, u.links, "
        "       us.background_color, us.accent_color, us.currency "
        "FROM sessions s JOIN users u ON u.id = s.user_id "
        "JOIN user_settings us ON us.user_id = u.id "
        "WHERE s.token_hash = $1 AND s.expires_at > NOW() AND u.role <> $2",
        _hash_token(token), ROLE_DISABLED,
    )
    if user is None:
        raise HTTPException(401, "Not logged in")
    return dict(user)

async def require_admin(user: dict = Depends(require_user)) -> dict:
    if user["role"] != ROLE_ADMIN:
        raise HTTPException(403, "Admins only")
    return user