import io
import zipfile

import pytest
from fastapi.testclient import TestClient

from app.main import app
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


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client


def test_bien_ban_endpoint(client):
    created = client.post(
        "/api/bien-ban",
        json={
            "date": "27/11/2026",
            "items": [{"product": "Sản phẩm A", "unit": "Cái", "quantity": "10"}],
        },
    )
    assert created.status_code == 200
    assert created.content[:2] == b"PK"
    xml = zipfile.ZipFile(io.BytesIO(created.content)).read("word/document.xml").decode("utf-8")
    assert "Sản phẩm A" in xml


def test_bien_ban_empty_items_400(client):
    resp = client.post("/api/bien-ban", json={"date": "27/11/2026", "items": []})
    assert resp.status_code == 400


def test_bien_ban_invalid_date_400(client):
    resp = client.post(
        "/api/bien-ban",
        json={"date": "không-hợp-lệ", "items": [{"product": "A", "unit": "Cái", "quantity": "1"}]},
    )
    assert resp.status_code == 400
