import io
import zipfile

import pytest

from app.services.bien_ban_export import build_bien_ban


def test_bien_ban_fills_date_and_items(tmp_path, monkeypatch):
    monkeypatch.setattr("app.services.bien_ban_export.EXPORT_DIR", tmp_path)
    path = build_bien_ban(
        [
            {"product": "Sản phẩm A", "unit": "Cái", "quantity": "10"},
            {"product": "Sản phẩm B", "unit": "Bộ", "quantity": "5"},
        ],
        "27/11/2026",
    )
    xml = zipfile.ZipFile(io.BytesIO(path.read_bytes())).read("word/document.xml").decode("utf-8")
    assert "27" in xml and "11" in xml and "2026" in xml
    assert "Sản phẩm A" in xml and "Sản phẩm B" in xml
    assert "Cái" in xml and "Bộ" in xml
    assert "SỐ LƯỢNG" in xml  # template intact


def test_bien_ban_empty_items_rejected():
    with pytest.raises(ValueError):
        build_bien_ban([], "27/11/2026")
