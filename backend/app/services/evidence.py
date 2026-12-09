"""Quy tắc đặt tên và thời gian cho ảnh bằng chứng giao nhận."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

# Việt Nam không có giờ mùa hè, dùng offset cố định để không phụ thuộc tzdata của máy chủ.
VIETNAM_TZ = timezone(timedelta(hours=7))
UTC = timezone.utc


def vn_now() -> datetime:
    return datetime.now(VIETNAM_TZ)


def utc_now() -> datetime:
    """Thời điểm lưu DB: naive UTC, serialize kèm múi giờ ở schema."""
    return datetime.now(UTC).replace(tzinfo=None)


def build_file_name(
    moment: datetime, extension: str, existing: set[str]
) -> str:
    """Tên dạng 14gio-25phut-14giay_10ngay-12thang-2026nam.jpg, thêm -2 nếu trùng."""
    suffix = extension if extension.startswith(".") else f".{extension}"
    base = (
        f"{moment:%H}gio-{moment:%M}phut-{moment:%S}giay"
        f"_{moment:%d}ngay-{moment:%m}thang-{moment:%Y}nam"
    )
    candidate = f"{base}{suffix}"
    index = 2
    while candidate in existing:
        candidate = f"{base}-{index}{suffix}"
        index += 1
    return candidate


def file_type_for(extension: str) -> str:
    return extension.lstrip(".").upper()


def storage_key_for(department_id: int, file_name: str) -> str:
    return f"evidence/{department_id}/{file_name}"
