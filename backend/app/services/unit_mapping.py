"""Đọc/ghi bảng mapping tên sản phẩm -> tên đơn vị tính.

Mapping được lưu trong database nên tồn tại qua các lần deploy/restart.
File JSON chỉ là dữ liệu mồi cho lần khởi tạo đầu tiên.
"""

from __future__ import annotations

import json

from sqlalchemy import delete, select

from ..config import BASE_DIR
from ..database import SessionLocal
from ..models import UnitMapping

SEED_PATH = BASE_DIR / "data" / "unit_mapping.json"


def _clean(mapping: dict) -> dict[str, str]:
    clean: dict[str, str] = {}
    for key, value in mapping.items():
        name = str(key).strip()
        unit = str(value).strip()
        if not name or not unit:
            raise ValueError("Tên sản phẩm và đơn vị tính không được để trống")
        clean[name] = unit
    return clean


def load_mapping() -> dict[str, str]:
    """Trả về toàn bộ mapping đang lưu trong database."""
    with SessionLocal() as db:
        rows = db.scalars(select(UnitMapping).order_by(UnitMapping.product)).all()
        return {row.product: row.unit for row in rows}


def save_mapping(mapping: dict) -> dict[str, str]:
    """Ghi đè toàn bộ mapping; raise ValueError nếu có cặp rỗng."""
    clean = _clean(mapping)
    with SessionLocal() as db:
        db.execute(delete(UnitMapping))
        db.add_all(
            UnitMapping(product=name, unit=unit) for name, unit in clean.items()
        )
        db.commit()
    return clean


def _read_seed() -> dict[str, str]:
    try:
        raw = SEED_PATH.read_text(encoding="utf-8")
    except OSError:
        return {}
    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        return {}
    if not isinstance(data, dict):
        return {}
    return {
        str(key).strip(): str(value).strip()
        for key, value in data.items()
        if str(key).strip() and str(value).strip()
    }


def seed_from_file() -> int:
    """Nạp mapping mồi khi bảng còn trống; trả về số cặp đã thêm."""
    with SessionLocal() as db:
        if db.scalar(select(UnitMapping).limit(1)) is not None:
            return 0
        seed = _read_seed()
        if not seed:
            return 0
        db.add_all(
            UnitMapping(product=name, unit=unit) for name, unit in seed.items()
        )
        db.commit()
        return len(seed)
