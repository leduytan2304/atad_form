"""Đọc/ghi bảng mapping tên sản phẩm -> tên đơn vị tính.

Mapping được lưu trong một file JSON để mọi người dùng chung một bản.
"""

from __future__ import annotations

import json
import os
import tempfile
import threading
from pathlib import Path

from ..config import BASE_DIR

MAPPING_PATH = BASE_DIR / "data" / "unit_mapping.json"
_LOCK = threading.Lock()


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
    """Trả về mapping đã lưu; file thiếu hoặc hỏng coi như chưa có mapping."""
    with _LOCK:
        try:
            raw = MAPPING_PATH.read_text(encoding="utf-8")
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


def save_mapping(mapping: dict) -> dict[str, str]:
    """Ghi đè toàn bộ mapping; raise ValueError nếu có cặp rỗng."""
    clean = _clean(mapping)
    with _LOCK:
        MAPPING_PATH.parent.mkdir(parents=True, exist_ok=True)
        handle, temp_name = tempfile.mkstemp(
            dir=MAPPING_PATH.parent, prefix=".unit_mapping-", suffix=".json"
        )
        try:
            with os.fdopen(handle, "w", encoding="utf-8") as stream:
                json.dump(clean, stream, ensure_ascii=False, indent=2)
                stream.write("\n")
            os.replace(temp_name, MAPPING_PATH)
        except Exception:
            try:
                os.unlink(temp_name)
            except OSError:
                pass
            raise
    return clean
