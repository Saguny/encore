import time
from datetime import date
from decimal import ROUND_HALF_UP, Decimal

import httpx
from fastapi import HTTPException

from app.db import get_pool

BASE_CURRENCY = "EUR"  # since we;re european we decided on EUR as base
RATES_URL = "https://api.frankfurter.dev/v1/latest"  # ECB reference rates, free, no key
REFRESH_HOURS = 12  # the ECB only publishes once a day anyway
CENT = Decimal("0.01")
COST_FIELDS = ("price", "travel_cost", "other_cost")  # merch prices are handled extra

_cache: dict[str, Decimal] = {}
_cache_until = 0.0


async def _refresh_from_api() -> None:
    async with httpx.AsyncClient(timeout=5) as client:
        r = await client.get(RATES_URL, params={"base": BASE_CURRENCY})
        r.raise_for_status()
        data = r.json()
    # the api tells us its base currency, that one is worth exactly "amount" (1) of itself
    rates = {**data["rates"], data["base"]: data["amount"]}
    rates_date = date.fromisoformat(data["date"])

    async with get_pool().acquire() as conn:
        async with conn.transaction():
            await conn.executemany(
                "INSERT INTO exchange_rates (currency, rate, base, rates_date) VALUES ($1, $2, $3, $4) "
                "ON CONFLICT (currency) DO UPDATE SET rate = EXCLUDED.rate, base = EXCLUDED.base, "
                "rates_date = EXCLUDED.rates_date, fetched_at = NOW()",
                [(cur, Decimal(str(rate)), data["base"], rates_date) for cur, rate in rates.items()],
            )
            # currencies the ECB dropped (like BGN when bulgaria got the euro) go away
            await conn.execute("DELETE FROM exchange_rates WHERE currency <> ALL($1::text[])", list(rates))

# {"EUR": 1, "USD": 1.1052,}, cached in memory for an hour so normal requests dont even hit the db
async def get_rates() -> dict[str, Decimal]:
    global _cache, _cache_until
    if time.monotonic() < _cache_until:
        return _cache

    pool = get_pool()
    stale = await pool.fetchval(
        "SELECT COALESCE(MIN(fetched_at) < NOW() - make_interval(hours => $1), TRUE) FROM exchange_rates",
        REFRESH_HOURS,
    )
    if stale:
        try:
            await _refresh_from_api()
        except (httpx.HTTPError, KeyError, ValueError):
            raise HTTPException(503, "Exchange rates are unavailable right now, try again later")

    rows = await pool.fetch("SELECT currency, rate FROM exchange_rates")
    _cache = {r["currency"]: r["rate"] for r in rows}
    _cache_until = time.monotonic() + 3600
    return _cache

# the currency everything gets shown in for this user
def user_currency(user: dict, rates: dict[str, Decimal]) -> str:
    cur = user["currency"]
    if cur not in rates:
        raise HTTPException(409, f"{cur} isn't supported anymore, pick another currency in your settings")
    return cur

# what you multiply an amount in from_cur with to get to_cur
def factor(from_cur: str, to_cur: str, rates: dict[str, Decimal]) -> Decimal:
    if from_cur not in rates or to_cur not in rates:
        raise HTTPException(503, f"No exchange rate between {from_cur} and {to_cur}")
    return rates[to_cur] / rates[from_cur]

def convert(amount, from_cur: str, to_cur: str, rates: dict[str, Decimal]) -> Decimal | None:
    if amount is None:
        return None
    # merch prices come out of json as float, str() first so we dont get float garbage digits
    amount = Decimal(str(amount))
    if from_cur == to_cur:
        return amount
    return (amount * factor(from_cur, to_cur, rates)).quantize(CENT, ROUND_HALF_UP)

# turns all costs of a log into the viewers currency, original_currency stays so the ui can show "≈ 70.50 USD"
def convert_log(log: dict, to_cur: str, rates: dict[str, Decimal]) -> dict:
    from_cur = log["currency"]
    log["original_currency"] = from_cur
    if from_cur == to_cur:
        return log
    for f in COST_FIELDS:
        log[f] = convert(log[f], from_cur, to_cur, rates)
    log["merch"] = [{**m, "price": convert(m["price"], from_cur, to_cur, rates)} for m in log["merch"]]
    log["currency"] = to_cur
    return log