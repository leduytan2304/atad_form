import json

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services import unit_mapping


@pytest.fixture()
def mapping_file(tmp_path, monkeypatch):
    path = tmp_path / "unit_mapping.json"
    path.write_text(
        json.dumps({"BROCHURE": "Cuốn", "USB": "Cái"}, ensure_ascii=False),
        encoding="utf-8",
    )
    monkeypatch.setattr(unit_mapping, "MAPPING_PATH", path)
    return path


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client


def test_get_mapping_returns_saved_pairs(client, mapping_file):
    response = client.get("/api/unit-mapping")
    assert response.status_code == 200
    assert response.json() == {"BROCHURE": "Cuốn", "USB": "Cái"}


def test_put_mapping_persists_to_file(client, mapping_file):
    response = client.put(
        "/api/unit-mapping",
        json={"mapping": {"TÚI KRAFT": "Túi", "BÚT CHÌ": "Cây"}},
    )
    assert response.status_code == 200
    assert response.json() == {"TÚI KRAFT": "Túi", "BÚT CHÌ": "Cây"}
    saved = json.loads(mapping_file.read_text(encoding="utf-8"))
    assert saved == {"TÚI KRAFT": "Túi", "BÚT CHÌ": "Cây"}


def test_put_mapping_trims_whitespace(client, mapping_file):
    response = client.put(
        "/api/unit-mapping",
        json={"mapping": {"  USB  ": "  Cái  "}},
    )
    assert response.status_code == 200
    assert response.json() == {"USB": "Cái"}


def test_put_mapping_rejects_blank_values(client, mapping_file):
    response = client.put("/api/unit-mapping", json={"mapping": {"USB": "   "}})
    assert response.status_code == 400
    # File cũ không bị ghi đè khi dữ liệu sai.
    saved = json.loads(mapping_file.read_text(encoding="utf-8"))
    assert saved == {"BROCHURE": "Cuốn", "USB": "Cái"}


def test_missing_file_returns_empty_mapping(tmp_path, monkeypatch):
    monkeypatch.setattr(unit_mapping, "MAPPING_PATH", tmp_path / "missing.json")
    assert unit_mapping.load_mapping() == {}
