import asyncio
import io
import logging
import mimetypes
import os
import uuid
from pathlib import Path

from fastapi import UploadFile, HTTPException
from PIL import Image, ImageOps, UnidentifiedImageError

from app.db import get_pool



log = logging.getLogger("uvicorn.error")


UPLOAD_DIR = Path(os.environ.get("UPLOAD_DIR", "uploads"))
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)  
MEDIA_PATH = "/media"  
PUBLIC_URL = os.environ.get("PUBLIC_URL", "http://localhost:8000").rstrip("/")
mimetypes.add_type("image/webp", ".webp") 

MAX_BYTES = 15 * 1024 * 1024  
MAX_PIXELS = 50_000_000       
ALLOWED_FORMATS = {"JPEG", "MPO", "PNG", "WEBP"} 
KEEP_UNUSED_HOURS = 1 

# longest side in px and avis get cut into a square
SIZES = {"photo": 2000, "banner": 2000, "avatar": 512}

UNUSED_UPLOADS = """
DELETE FROM uploads up
WHERE up.created_at < NOW() - make_interval(hours => $1)
  AND NOT EXISTS (SELECT 1 FROM log_photos p WHERE p.url LIKE '%/' || up.filename)
  AND NOT EXISTS (SELECT 1 FROM logs l WHERE l.snapshot_url LIKE '%/' || up.filename)
  AND NOT EXISTS (SELECT 1 FROM users u WHERE u.avatar_url LIKE '%/' || up.filename
                                           OR u.banner_url LIKE '%/' || up.filename)
RETURNING up.filename
"""


async def _read_limited(file: UploadFile) -> bytes:
    data = await file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Image is too big, max is 15 MB")
    return data

def _process(data: bytes, kind: str) -> bytes:
    try:
        img = Image.open(io.BytesIO(data))  # we only read the header here, not the image so tis a little faster
        if img.format not in ALLOWED_FORMATS:
            raise HTTPException(415, "Only JPEG, PNG and WebP images are allowed")
        if img.width * img.height > MAX_PIXELS:
            raise HTTPException(413, "Image has way too many pixels :P")
        img.load()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise HTTPException(415, "That's not an image (or a broken one)")

    img = ImageOps.exif_transpose(img)
    img = img.convert("RGBA" if img.mode in ("RGBA", "LA", "P") else "RGB")
    size = SIZES[kind]
    if kind == "avatar":
        img = ImageOps.fit(img, (size, size), Image.Resampling.LANCZOS)
    else:
        img.thumbnail((size, size), Image.Resampling.LANCZOS)

    out = io.BytesIO()
    img.save(out, "WEBP", quality=85)
    return out.getvalue()

async def save_image(file: UploadFile, kind: str, user_id: int) -> str:
    data = await _read_limited(file)
    webp = await asyncio.to_thread(_process, data, kind)
    filename = f"{uuid.uuid4().hex}.webp"  # random so nobody can guess other peoples file names cuz that would be bad
    await asyncio.to_thread((UPLOAD_DIR / filename).write_bytes, webp)
    await get_pool().execute(
        "INSERT INTO uploads (filename, user_id, kind) VALUES ($1, $2, $3)",
        filename, user_id, kind,
    )
    return f"{PUBLIC_URL}{MEDIA_PATH}/{filename}"

async def delete_unused_uploads() -> int:
    rows = await get_pool().fetch(UNUSED_UPLOADS, KEEP_UNUSED_HOURS)
    for row in rows:
        (UPLOAD_DIR / row["filename"]).unlink(missing_ok=True)
    if rows:
        log.info("Deleted %d unused uploads", len(rows))
    return len(rows)


# cleanup loop
async def cleanup_loop() -> None:
    while True:
        try:
            await delete_unused_uploads()
        except Exception:
            log.exception("Upload cleanup failed")  # tries again so the server doesnt go down alltogether
        await asyncio.sleep(3600)