import asyncio
import logging
import os
from contextlib import asynccontextmanager

from dotenv import load_dotenv
load_dotenv() # this reads .env into os.environ so it has to be here at the top to run before anything else

from asyncpg import CharacterNotInRepertoireError, DataError, UntranslatableCharacterError
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.db import init_pool, close_pool, get_pool
from app import discover, music_api, storage
from app.routes import auth as auth_routes
from app.routes import log as log_routes
from app.routes import artists as artist_routes
from app.routes import user as user_routes
from app.routes import uploads as upload_routes
from app.routes import lists as list_routes
from app.routes import follows as follow_routes
from app.routes import comments as comment_routes
from app.routes import encores as encore_routes
from app.routes import admin as admin_routes
from app.routes import discover as discover_routes

log = logging.getLogger("uvicorn.error")

@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_pool()
    if code := os.environ.get("DEV_INVITE_CODE"):
        await get_pool().execute("INSERT INTO invite_codes (code) VALUES ($1) ON CONFLICT DO NOTHING", code) # for new dev dbs, a new invite code
    cleanup = asyncio.create_task(storage.cleanup_loop())
    similar = asyncio.create_task(discover.similar_loop())
    yield # anything above ^ runs at startup, anything below (arrow down i dont have one) runs after at shutdown
    cleanup.cancel()
    similar.cancel()
    await close_pool()
    await music_api.close()  # close the httpx client so we dont leak sockets

app = FastAPI(title="Encore API", lifespan=lifespan)

# cors allows the frontend at a different origin or port to call this API from the browser
# allow_credentials=true is needed so login cookies get sent along :P
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.environ.get("CORS_ORIGINS", "http://localhost:4200").split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.exception_handler(DataError)
async def bad_value(request: Request, exc: DataError):
    too_big = isinstance(exc.__cause__, OverflowError)
    bad_text = isinstance(exc, (CharacterNotInRepertoireError, UntranslatableCharacterError))
    if not too_big and not bad_text:
        raise exc
    log.warning("%s %s got a value postgres cant store: %s", request.method, request.url.path, exc)
    return JSONResponse({"detail": "A number is too big or a text contains invalid characters"}, status_code=422)

app.include_router(auth_routes.router)
app.include_router(follow_routes.router)  # before user_routes or /user/search gets caught by /user/{username}
app.include_router(user_routes.router)
app.include_router(log_routes.router)
app.include_router(artist_routes.router)
app.include_router(upload_routes.router)
app.include_router(list_routes.router)
app.include_router(comment_routes.router)
app.include_router(encore_routes.router)
app.include_router(admin_routes.router)
app.include_router(discover_routes.router)

app.mount(storage.MEDIA_PATH, StaticFiles(directory=storage.UPLOAD_DIR), name="media")

@app.get("/api/health")
async def health():
    result = await get_pool().fetchval("SELECT 1")
    return {"status": "ok", "db": result}
