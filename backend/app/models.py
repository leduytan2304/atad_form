from datetime import datetime

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


def now() -> datetime:
    return datetime.now()


class ProfileSet(Base):
    """Một bộ dữ liệu cố định (thông tin người đề xuất)."""

    __tablename__ = "profile_sets"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    full_name: Mapped[str] = mapped_column(String(200), default="")
    position: Mapped[str] = mapped_column(String(200), default="")
    department: Mapped[str] = mapped_column(String(200), default="")
    document_number: Mapped[str] = mapped_column(String(100), default="")
    document_date: Mapped[str] = mapped_column(String(100), default="")
    reference: Mapped[str] = mapped_column(String(300), default="")
    is_active: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class ContentTemplate(Base):
    """Dữ liệu mẫu để tái sử dụng."""

    __tablename__ = "content_templates"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    category: Mapped[str] = mapped_column(String(100), default="Khác")
    content: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=now, onupdate=now)


class Submission(Base):
    """Một tờ trình đã lưu."""

    __tablename__ = "submissions"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(300), default="")
    profile_id: Mapped[int | None] = mapped_column(
        ForeignKey("profile_sets.id", ondelete="SET NULL"), nullable=True
    )
    profile_name: Mapped[str] = mapped_column(String(200), default="")
    full_name: Mapped[str] = mapped_column(String(200), default="")
    position: Mapped[str] = mapped_column(String(200), default="")
    department: Mapped[str] = mapped_column(String(200), default="")
    document_number: Mapped[str] = mapped_column(String(100), default="")
    document_date: Mapped[str] = mapped_column(String(100), default="")
    reference: Mapped[str] = mapped_column(String(300), default="")
    content: Mapped[str] = mapped_column(Text, default="")
    requests_json: Mapped[str] = mapped_column(Text, default="[]")
    reason: Mapped[str] = mapped_column(Text, default="")
    reason_image_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    docx_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=now, onupdate=now)

    profile: Mapped[ProfileSet | None] = relationship()


class Unit(Base):
    """Đơn vị tính dùng khi lập tờ trình, quản lý độc lập với sản phẩm."""

    __tablename__ = "units"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=now, onupdate=now)


class UnitMapping(Base):
    """Đơn vị tính mặc định theo tên sản phẩm, dùng chung cho mọi người."""

    __tablename__ = "unit_mappings"

    product: Mapped[str] = mapped_column(String(200), primary_key=True)
    unit: Mapped[str] = mapped_column(String(100))


class SampleDataCard(Base):
    """Một mục dữ liệu mẫu để sao chép nhanh khi soạn tờ trình."""

    __tablename__ = "sample_data_cards"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    # Danh sách {"label": ..., "value": ...}; JSON giữ nguyên thứ tự dòng.
    lines: Mapped[list[dict[str, str]]] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=now, onupdate=now)


class Department(Base):
    """Phòng ban sở hữu một thư viện ảnh bằng chứng giao nhận riêng."""

    __tablename__ = "departments"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=now, onupdate=now)

    images: Mapped[list["DeliveryEvidenceImage"]] = relationship(
        back_populates="department",
        cascade="all, delete-orphan",
    )


class DeliveryEvidenceImage(Base):
    """Metadata một ảnh bằng chứng giao nhận lưu trên Supabase S3."""

    __tablename__ = "delivery_evidence_images"
    __table_args__ = (
        UniqueConstraint(
            "department_id", "file_name", name="uq_evidence_department_file"
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    department_id: Mapped[int] = mapped_column(
        ForeignKey("departments.id", ondelete="CASCADE"), index=True
    )
    file_name: Mapped[str] = mapped_column(String(300))
    file_path: Mapped[str] = mapped_column(String(500), unique=True)
    file_type: Mapped[str] = mapped_column(String(20), default="JPG")
    file_size: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now, index=True)

    department: Mapped[Department] = relationship(back_populates="images")


class UploadedImage(Base):
    """Metadata ảnh lưu trên Supabase S3 (hoặc ổ đĩa khi chạy local)."""

    __tablename__ = "uploaded_images"

    id: Mapped[int] = mapped_column(primary_key=True)
    # Khóa object trên S3, ví dụ: images/9f2c...png
    storage_key: Mapped[str] = mapped_column(String(500), unique=True)
    bucket: Mapped[str] = mapped_column(String(200), default="")
    original_name: Mapped[str] = mapped_column(String(300))
    mime_type: Mapped[str] = mapped_column(String(100))
    size_bytes: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
