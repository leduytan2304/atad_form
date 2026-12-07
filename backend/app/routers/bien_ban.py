from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

from ..schemas import BienBanCreate
from ..services.bien_ban_export import build_bien_ban

router = APIRouter(prefix="/api/bien-ban", tags=["bien-ban"])

DOCX_MEDIA_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


@router.post("")
def create_bien_ban(payload: BienBanCreate):
    if not payload.items:
        raise HTTPException(400, "Chưa có sản phẩm nào")
    path = build_bien_ban([item.model_dump() for item in payload.items])
    return FileResponse(
        path,
        media_type=DOCX_MEDIA_TYPE,
        headers={"Content-Disposition": 'attachment; filename="bien-ban-giao-nhan.docx"'},
    )
