from typing import Literal

from fastapi import APIRouter, Depends, File, Query, UploadFile
from pydantic import BaseModel

from app.auth import require_user
from app.routes.auth import NOT_LOGGED_IN, ErrorOut
from app.storage import save_image

router = APIRouter(prefix="/api")


class UploadOut(BaseModel):
    url: str


@router.post("/upload", status_code=201, response_model=UploadOut, summary="Upload an image and youll get an url back",
             responses=NOT_LOGGED_IN | {
                 413: {"model": ErrorOut, "description": "File bigger than 15 MB or too many pixels"},
                 415: {"model": ErrorOut, "description": "Not a JPEG, PNG or WebP image"},
             })
async def upload(
    file: UploadFile = File(description="JPEG, PNG or WebP, max 15 MB"),
    kind: Literal["photo", "avatar", "banner"] = Query("photo", description="avatar gets cut into a 512px square"),
    user: dict = Depends(require_user),
):
    return {"url": await save_image(file, kind, user["id"])}
