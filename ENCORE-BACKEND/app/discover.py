import asyncio
import logging
import random

import httpx

from app import music_api
from app.auth import ROLE_DISABLED
from app.db import get_pool

log = logging.getLogger("uvicorn.error")

SIMILAR_MAX_AGE_DAYS = 30  # after that similar artists get fetched again
SIMILAR_PER_RUN = 20       # artists per loop run, the ones without mbid need musicbrainz lookups at 1 per second
RESOLVE_BY_NAME = 25       # how many similar artists without mbid we look up on musicbrainz per artist
TOP_SEEDS = 15             # your biggest artists are always in
RANDOM_SEEDS = 10          # plus some random smaller ones so it changes every day
RESULTS = 30               # how many recommendations a user gets


# everything a user did with an artist, turned into one weight per artist
# presence = how much the artist was in your life: headliner 3, festival 1.5, support 1, encore 3, in one of your lists 1
#            older stuff counts less, half as much per year
# liking   = (average rating / 10) ^ 1.5, newer ratings count more (half per 2 years), no rating at all = 0.6
# weight   = presence * liking
SEED_WEIGHTS = """
WITH events AS (
    SELECT la.artist_id,
           CASE WHEN l.type = 'festival' THEN 1.5 WHEN la.role = 'headliner' THEN 3 ELSE 1 END
             * power(0.5, GREATEST(CURRENT_DATE - l.date_start, 0) / 365.0) AS presence,
           l.rating,
           power(0.5, GREATEST(CURRENT_DATE - l.date_start, 0) / 730.0) AS rating_weight
    FROM log_artists la JOIN logs l ON l.id = la.log_id
    WHERE l.user_id = $1
    UNION ALL
    SELECT artist_id, 3 * power(0.5, EXTRACT(EPOCH FROM NOW() - created_at) / 86400 / 365.0), 10, 1
    FROM encores WHERE user_id = $1
    UNION ALL
    SELECT i.artist_id, 1, NULL, 0
    FROM list_items i JOIN lists li ON li.id = i.list_id
    WHERE li.user_id = $1 AND i.artist_id IS NOT NULL
)
SELECT e.artist_id, a.similar_at IS NOT NULL AS has_similar,
       SUM(presence) * COALESCE(power(
           SUM(rating * rating_weight) FILTER (WHERE rating IS NOT NULL)
           / NULLIF(SUM(rating_weight) FILTER (WHERE rating IS NOT NULL), 0) / 10.0, 1.5), 0.6)::float8 AS weight
FROM events e JOIN artists a ON a.id = e.artist_id
GROUP BY e.artist_id, a.similar_at
"""


# similar artists, shared by everyone

# last.fm leaves the mbid out for a lot of small artists, so we find them by name
# first in our own db (only if the name is unique there), then on musicbrainz for the most similar ones
async def _resolve(similar: list[dict]) -> dict[str, int]:
    pool = get_pool()
    with_mbid = [s for s in similar if s["mbid"]]
    await pool.executemany(
        "INSERT INTO artists (mbid, name) VALUES ($1, $2) ON CONFLICT (mbid) DO NOTHING",
        [(s["mbid"], s["name"]) for s in with_mbid],
    )
    by_mbid = dict(await pool.fetch("SELECT mbid, id FROM artists WHERE mbid = ANY($1::text[])", [s["mbid"] for s in with_mbid]))
    ids = {s["name"].lower(): by_mbid[s["mbid"]] for s in with_mbid if s["mbid"] in by_mbid}

    missing = [s["name"] for s in similar if not s["mbid"]]
    for r in await pool.fetch(
        "SELECT LOWER(name) AS name, MIN(id) AS id FROM artists WHERE LOWER(name) = ANY($1::text[]) "
        "GROUP BY LOWER(name) HAVING COUNT(*) = 1",
        [n.lower() for n in missing],
    ):
        ids[r["name"]] = r["id"]

    for name in [n for n in missing if n.lower() not in ids][:RESOLVE_BY_NAME]:
        found = await music_api.search_artists(name, 5)  # if musicbrainz is down this raises and the whole artist is tried again next run
        hit = next((a for a in found if a["name"].lower() == name.lower()), None)
        if hit is None:
            continue
        await pool.execute(
            "INSERT INTO artists (mbid, name, type, country, disambiguation, begin_year, end_year, ended) "
            "VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (mbid) DO NOTHING",
            hit["mbid"], hit["name"], hit["type"], hit["country"], hit["disambiguation"],
            hit["begin_year"], hit["end_year"], hit["ended"],
        )
        ids[name.lower()] = await pool.fetchval("SELECT id FROM artists WHERE mbid = $1", hit["mbid"])
    return ids

async def fetch_similar(artist_id: int, mbid: str, links: dict) -> None:
    similar = await music_api.similar_artists(mbid, links)
    ids = await _resolve(similar)
    rows = {}
    for s in similar:
        similar_id = ids.get(s["name"].lower())
        if similar_id and similar_id != artist_id:
            rows[similar_id] = max(s["match"], rows.get(similar_id, 0))
    async with get_pool().acquire() as conn:
        async with conn.transaction():
            await conn.execute("DELETE FROM artist_similar WHERE artist_id = $1", artist_id)
            await conn.executemany(
                "INSERT INTO artist_similar (artist_id, similar_id, match) VALUES ($1, $2, $3)",
                [(artist_id, similar_id, match) for similar_id, match in rows.items()],
            )
            await conn.execute("UPDATE artists SET similar_at = NOW() WHERE id = $1", artist_id)

# only artists someone actually logged, encored or put in a list, not every artist that ever showed up as similar
async def fetch_missing_similar(limit: int = SIMILAR_PER_RUN) -> int:
    rows = await get_pool().fetch(
        "SELECT id, mbid, links FROM artists a "
        "WHERE (a.similar_at IS NULL OR a.similar_at < NOW() - make_interval(days => $1)) "
        "AND (EXISTS (SELECT 1 FROM log_artists la WHERE la.artist_id = a.id) "
        "  OR EXISTS (SELECT 1 FROM encores e WHERE e.artist_id = a.id) "
        "  OR EXISTS (SELECT 1 FROM list_items i WHERE i.artist_id = a.id)) "
        "ORDER BY a.similar_at NULLS FIRST LIMIT $2",
        SIMILAR_MAX_AGE_DAYS, limit,
    )
    for r in rows:
        try:
            await fetch_similar(r["id"], r["mbid"], r["links"])
        except music_api.LastfmError as e:
            log.warning("last.fm similar artists failed, trying again next run: %s", e)
            break  # wrong key, no pro or rate limit, every other artist would fail the same way
        except httpx.HTTPError as e:
            log.warning("last.fm or musicbrainz not reachable, trying again next run: %s", e)
            break
    return len(rows)

# runs forever next to the api, new logs get their similar artists within a minute and old ones get refreshed
async def similar_loop() -> None:
    while True:
        try:
            await fetch_missing_similar()
        except Exception:
            log.exception("similar artists loop crashed, trying again in a minute")
        await asyncio.sleep(60)


# per user

async def seed_weights(user_id: int) -> list[dict]:
    return [dict(r) for r in await get_pool().fetch(SEED_WEIGHTS, user_id)]

def _pick_seeds(weights: list[dict]) -> dict[int, float]:
    ready = sorted((w for w in weights if w["has_similar"] and w["weight"] > 0), key=lambda w: -w["weight"])
    seeds = ready[:TOP_SEEDS]
    rest = ready[TOP_SEEDS:]
    # weighted random without repeats, bigger weight = more likely (same as ORDER BY random() ^ (1 / weight))
    rest.sort(key=lambda w: random.random() ** (1 / w["weight"]), reverse=True)
    return {w["artist_id"]: w["weight"] for w in seeds + rest[:RANDOM_SEEDS]}

def _damping(listeners: int | None) -> float:
    # giant bands get pushed down a little so its not just the top 50 every time, unknown = middle of the road
    return (10_000 if listeners is None else listeners + 1_000) ** -0.15

async def reroll(user_id: int) -> None:
    pool = get_pool()
    weights = await seed_weights(user_id)
    seeds = _pick_seeds(weights)

    known = {w["artist_id"] for w in weights}
    known |= {r["artist_id"] for r in await pool.fetch("SELECT artist_id FROM discover_dismissed WHERE user_id = $1", user_id)}

    # contributions[candidate][seed] = seed weight * how similar they are
    contributions: dict[int, dict[int, float]] = {}
    damping: dict[int, float] = {}
    rows = await pool.fetch(
        "SELECT s.artist_id AS seed, s.similar_id, s.match, a.listeners "
        "FROM artist_similar s JOIN artists a ON a.id = s.similar_id WHERE s.artist_id = ANY($1::int[])",
        list(seeds),
    )
    for r in rows:
        if r["similar_id"] in known:
            continue
        contributions.setdefault(r["similar_id"], {})[r["seed"]] = seeds[r["seed"]] * r["match"]
        damping[r["similar_id"]] = _damping(r["listeners"])

    # pick one by one, every time a seed is the main reason for a pick its other candidates count half
    # so 30 radiohead lookalikes dont push out everything else
    factor = {seed: 1.0 for seed in seeds}
    picks = []
    while contributions and len(picks) < RESULTS:
        def score(c: int) -> float:
            return damping[c] * sum(v * factor[s] for s, v in contributions[c].items())
        best = max(contributions, key=score)
        because = max(contributions[best], key=lambda s: contributions[best][s] * factor[s])
        picks.append((best, because, score(best)))
        factor[because] *= 0.5
        del contributions[best]

    async with pool.acquire() as conn:
        async with conn.transaction():
            # locks the user so two tabs rerolling at the same time dont both insert and crash
            await conn.execute("SELECT 1 FROM users WHERE id = $1 FOR UPDATE", user_id)
            await conn.execute("DELETE FROM recommendations WHERE user_id = $1", user_id)
            await conn.executemany(
                "INSERT INTO recommendations (user_id, artist_id, because_id, score, position) VALUES ($1, $2, $3, $4, $5)",
                [(user_id, artist, because, s, i) for i, (artist, because, s) in enumerate(picks)],
            )
            await conn.execute("UPDATE users SET discover_at = NOW() WHERE id = $1", user_id)

# once a day, or earlier when one of your artists got new similar artists (like right after you logged something new)
async def needs_reroll(user_id: int) -> bool:
    return await get_pool().fetchval(
        "SELECT u.discover_at IS NULL OR u.discover_at::date < CURRENT_DATE "
        "    OR EXISTS (SELECT 1 FROM artists a WHERE a.similar_at > u.discover_at AND a.id IN ("
        "        SELECT la.artist_id FROM log_artists la JOIN logs l ON l.id = la.log_id WHERE l.user_id = u.id "
        "        UNION SELECT artist_id FROM encores WHERE user_id = u.id "
        "        UNION SELECT i.artist_id FROM list_items i JOIN lists li ON li.id = i.list_id WHERE li.user_id = u.id)) "
        "FROM users u WHERE u.id = $1 AND u.role <> $2",
        user_id, ROLE_DISABLED,
    )
