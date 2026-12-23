import os
import json
import asyncpg
from pathlib import Path


MIGRATION_LOCK_KEY = 67676767
MIGRATIONS_DIR = Path(__file__).parent.parent / "migrations"
_pool: asyncpg.Pool | None = None

# lets asyncpg turn json columns into python dicts and back automatically
async def _init_conn(conn: asyncpg.Connection) -> None:
    await conn.set_type_codec("jsonb", encoder=json.dumps, decoder=json.loads, schema="pg_catalog")
    await conn.set_type_codec("json", encoder=json.dumps, decoder=json.loads, schema="pg_catalog")

# a pool keeps a few connections open so that each request doesnt need to reconnect
async def init_pool() -> asyncpg.Pool:
    global _pool 
    _pool = await asyncpg.create_pool(
        os.environ['DATABASE_URL'],
        min_size=int(os.environ.get("DB_POOL_MIN", 2)),
        max_size=int(os.environ.get("DB_POOL_MAX", 10)),
        init=_init_conn,
    )
    await _migrate()
    return _pool


async def close_pool() -> None:
    global _pool
    if _pool:
        await _pool.close()
        _pool = None

def get_pool() -> asyncpg.Pool:
    if _pool is None:
        raise RuntimeError("Database pool not initialized - was init_pool() called?")
    return _pool

def like_pattern(text: str) -> str:
    return "%" + text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"

# this runs every .sql file in migrations/ once in filename order, the schema_migrations table remembers which files have already run 
async def _migrate() -> None:
    async with get_pool().acquire() as conn:
        # locking first, so two server processes starting at the same time dont migrate twice, race condition
        await conn.execute("SELECT pg_advisory_lock($1)", MIGRATION_LOCK_KEY)
        try:
            await conn.execute(
                "CREATE TABLE IF NOT EXISTS schema_migrations "
                "(filename TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())"
            )
            applied = {r["filename"] for r in await conn.fetch("SELECT filename FROM schema_migrations")}

            for path in sorted(MIGRATIONS_DIR.glob("*.sql")):
                if path.name in applied:
                    continue

                # all or nothing, if any statements fails everything from this file will be rolled back
                async with conn.transaction():
                    await conn.execute(path.read_text(encoding="utf-8"))
                    await conn.execute("INSERT INTO schema_migrations (filename) VALUES ($1)", path.name)
        finally:
            await conn.execute("SELECT pg_advisory_unlock($1)", MIGRATION_LOCK_KEY)