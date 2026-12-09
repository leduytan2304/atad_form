from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import Response as FileResponse
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from ..config import MAX_IMAGE_BYTES
from ..database import get_db
from ..models import DeliveryEvidenceImage, Department
from ..schemas import DepartmentCreate, DepartmentRead, DepartmentUpdate, EvidenceImageRead
from ..services import evidence, image_processing, storage

router = APIRouter(prefix="/api/departments", tags=["departments"])

MIME_BY_TYPE = {
    "JPG": "image/jpeg",
    "JPEG": "image/jpeg",
    "PNG": "image/png",
    "WEBP": "image/webp",
    "GIF": "image/gif",
}


def _image_url(department_id: int, image_id: int) -> str:
    return f"/api/departments/{department_id}/images/{image_id}/file"


def _read_department(department: Department, image_count: int) -> DepartmentRead:
    return DepartmentRead(
        id=department.id,
        name=department.name,
        image_count=image_count,
        created_at=department.created_at,
        updated_at=department.updated_at,
    )


def _count_images(db: Session, department_id: int) -> int:
    return db.scalar(
        select(func.count())
        .select_from(DeliveryEvidenceImage)
        .where(DeliveryEvidenceImage.department_id == department_id)
    ) or 0


def _read_image(image: DeliveryEvidenceImage) -> EvidenceImageRead:
    return EvidenceImageRead(
        id=image.id,
        department_id=image.department_id,
        file_name=image.file_name,
        file_type=image.file_type,
        file_size=image.file_size,
        created_at=image.created_at,
        url=_image_url(image.department_id, image.id),
    )


def _get_department(db: Session, department_id: int) -> Department:
    department = db.get(Department, department_id)
    if department is None:
        raise HTTPException(404, "Không tìm thấy phòng ban")
    return department


def _name_taken(db: Session, name: str, exclude_id: int | None = None) -> bool:
    key = name.casefold()
    for department in db.scalars(select(Department)).all():
        if department.id != exclude_id and department.name.casefold() == key:
            return True
    return False


@router.get("", response_model=list[DepartmentRead])
def list_departments(db: Session = Depends(get_db)):
    counts = dict(
        db.execute(
            select(
                DeliveryEvidenceImage.department_id, func.count(DeliveryEvidenceImage.id)
            ).group_by(DeliveryEvidenceImage.department_id)
        ).all()
    )
    departments = db.scalars(select(Department).order_by(Department.id)).all()
    return [
        _read_department(department, counts.get(department.id, 0))
        for department in departments
    ]


@router.post("", response_model=DepartmentRead, status_code=201)
def create_department(payload: DepartmentCreate, db: Session = Depends(get_db)):
    if _name_taken(db, payload.name):
        raise HTTPException(409, "Tên phòng ban đã tồn tại")
    department = Department(name=payload.name)
    db.add(department)
    db.commit()
    db.refresh(department)
    return _read_department(department, 0)


@router.put("/{department_id}", response_model=DepartmentRead)
def update_department(
    department_id: int, payload: DepartmentUpdate, db: Session = Depends(get_db)
):
    department = _get_department(db, department_id)
    if _name_taken(db, payload.name, exclude_id=department_id):
        raise HTTPException(409, "Tên phòng ban đã tồn tại")
    department.name = payload.name
    db.commit()
    db.refresh(department)
    return _read_department(department, _count_images(db, department_id))


@router.delete("/{department_id}", status_code=204)
def delete_department(department_id: int, db: Session = Depends(get_db)):
    department = _get_department(db, department_id)
    images = db.scalars(
        select(DeliveryEvidenceImage).where(
            DeliveryEvidenceImage.department_id == department_id
        )
    ).all()

    # Xóa file trước: nếu S3 lỗi thì DB giữ nguyên để người dùng thử lại.
    for image in images:
        try:
            storage.delete_image(image.file_path)
        except Exception as exc:
            raise HTTPException(
                502, "Không xóa được toàn bộ ảnh trên Supabase S3"
            ) from exc

    db.execute(
        delete(DeliveryEvidenceImage).where(
            DeliveryEvidenceImage.department_id == department_id
        )
    )
    db.delete(department)
    db.commit()


@router.get("/{department_id}/images", response_model=list[EvidenceImageRead])
def list_images(
    department_id: int,
    q: str = "",
    order: str = "desc",
    db: Session = Depends(get_db),
):
    _get_department(db, department_id)
    ordering = (
        DeliveryEvidenceImage.created_at.asc(), DeliveryEvidenceImage.id.asc()
    ) if order == "asc" else (
        DeliveryEvidenceImage.created_at.desc(), DeliveryEvidenceImage.id.desc()
    )
    images = db.scalars(
        select(DeliveryEvidenceImage)
        .where(DeliveryEvidenceImage.department_id == department_id)
        .order_by(*ordering)
    ).all()

    needle = q.strip().casefold()
    if needle:
        images = [image for image in images if needle in image.file_name.casefold()]
    return [_read_image(image) for image in images]


@router.post(
    "/{department_id}/images", response_model=list[EvidenceImageRead], status_code=201
)
async def upload_images(
    department_id: int,
    files: list[UploadFile] = File(...),
    db: Session = Depends(get_db),
):
    department = _get_department(db, department_id)
    if not files:
        raise HTTPException(400, "Chưa chọn ảnh nào")

    prepared: list[tuple[bytes, str, str]] = []
    for upload in files:
        content_type = (upload.content_type or "").lower()
        if not content_type.startswith("image/"):
            raise HTTPException(400, "Chỉ chấp nhận file hình ảnh")
        data = await upload.read()
        if not data:
            raise HTTPException(400, "File ảnh rỗng")
        if len(data) > MAX_IMAGE_BYTES:
            raise HTTPException(400, "Ảnh vượt quá 10MB")
        try:
            normalized, suffix, stored_type, _size = image_processing.normalize_image(data)
        except Exception as exc:
            raise HTTPException(400, "File không phải ảnh hợp lệ hoặc ảnh bị lỗi") from exc
        prepared.append((normalized, suffix, stored_type))

    taken = set(
        db.scalars(
            select(DeliveryEvidenceImage.file_name).where(
                DeliveryEvidenceImage.department_id == department_id
            )
        ).all()
    )
    moment = evidence.vn_now()
    created_at = evidence.utc_now()

    stored: list[tuple[str, str, str, str, int]] = []
    try:
        for data, suffix, stored_type in prepared:
            file_name = evidence.build_file_name(moment, suffix, taken)
            taken.add(file_name)
            key = evidence.storage_key_for(department.id, file_name)
            storage.save_image_at(key, data, stored_type)
            stored.append((file_name, key, suffix, stored_type, len(data)))
    except Exception as exc:
        for _file_name, key, _suffix, _stored_type, _size in stored:
            try:
                storage.delete_image(key)
            except Exception:
                pass
        raise HTTPException(502, "Không lưu được ảnh lên Supabase S3") from exc

    images: list[DeliveryEvidenceImage] = []
    try:
        for file_name, key, suffix, _stored_type, size in stored:
            image = DeliveryEvidenceImage(
                department_id=department.id,
                file_name=file_name,
                file_path=key,
                file_type=evidence.file_type_for(suffix),
                file_size=size,
                created_at=created_at,
            )
            db.add(image)
            images.append(image)
        db.commit()
    except Exception as exc:
        db.rollback()
        for _file_name, key, _suffix, _stored_type, _size in stored:
            try:
                storage.delete_image(key)
            except Exception:
                pass
        raise HTTPException(502, "Không lưu được thông tin ảnh vào database") from exc

    for image in images:
        db.refresh(image)
    return [_read_image(image) for image in images]


@router.delete("/{department_id}/images/{image_id}", status_code=204)
def delete_image(department_id: int, image_id: int, db: Session = Depends(get_db)):
    image = db.scalar(
        select(DeliveryEvidenceImage).where(
            DeliveryEvidenceImage.id == image_id,
            DeliveryEvidenceImage.department_id == department_id,
        )
    )
    if image is None:
        raise HTTPException(404, "Không tìm thấy ảnh")

    try:
        storage.delete_image(image.file_path)
    except Exception as exc:
        raise HTTPException(502, "Không xóa được ảnh trên Supabase S3") from exc

    db.delete(image)
    db.commit()


@router.get("/{department_id}/images/{image_id}/file")
def serve_image(department_id: int, image_id: int, db: Session = Depends(get_db)):
    image = db.scalar(
        select(DeliveryEvidenceImage).where(
            DeliveryEvidenceImage.id == image_id,
            DeliveryEvidenceImage.department_id == department_id,
        )
    )
    if image is None:
        raise HTTPException(404, "Không tìm thấy ảnh")

    data = storage.read_image(image.file_path)
    if data is None:
        raise HTTPException(404, "Không tìm thấy file ảnh trên kho lưu trữ")

    return FileResponse(
        content=data,
        media_type=MIME_BY_TYPE.get(image.file_type.upper(), "application/octet-stream"),
        headers={"Cache-Control": "private, max-age=3600"},
    )
