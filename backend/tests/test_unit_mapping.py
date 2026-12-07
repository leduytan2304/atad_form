import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, select

from app.database import Base, SessionLocal, engine
from app.main import app
from app.models import UnitMapping
from app.services import unit_mapping


@pytest.fixture(scope="module", autouse=True)
def database():
    Base.metadata.create_all(bind=engine)


@pytest.fixture()
def empty_mapping():
    def clear():
        with SessionLocal() as db:
            db.execute(delete(UnitMapping))
            db.commit()

    clear()
    yield
    clear()


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client


def test_save_mapping_persists_to_database(empty_mapping):
    saved = unit_mapping.save_mapping({"BROCHURE": "Cuốn", "USB": "Cái"})
    assert saved == {"BROCHURE": "Cuốn", "USB": "Cái"}

    with SessionLocal() as db:
        rows = db.scalars(select(UnitMapping).order_by(UnitMapping.product)).all()
        assert [(row.product, row.unit) for row in rows] == [
            ("BROCHURE", "Cuốn"),
            ("USB", "Cái"),
        ]

    assert unit_mapping.load_mapping() == {"BROCHURE": "Cuốn", "USB": "Cái"}


def test_save_mapping_replaces_previous_entries(empty_mapping):
    unit_mapping.save_mapping({"BROCHURE": "Cuốn"})
    unit_mapping.save_mapping({"USB": "Cái"})
    assert unit_mapping.load_mapping() == {"USB": "Cái"}


def test_save_mapping_trims_whitespace(empty_mapping):
    saved = unit_mapping.save_mapping({"  USB  ": "  Cái  "})
    assert saved == {"USB": "Cái"}
    assert unit_mapping.load_mapping() == {"USB": "Cái"}


def test_save_mapping_rejects_blank_values(empty_mapping):
    unit_mapping.save_mapping({"USB": "Cái"})
    with pytest.raises(ValueError):
        unit_mapping.save_mapping({"USB": "   "})
    # Dữ liệu cũ không bị ghi đè khi dữ liệu sai.
    assert unit_mapping.load_mapping() == {"USB": "Cái"}


def test_load_mapping_returns_empty_when_no_rows(empty_mapping):
    assert unit_mapping.load_mapping() == {}


def test_seed_from_file_populates_only_when_empty(empty_mapping):
    assert unit_mapping.seed_from_file() > 0
    seeded = unit_mapping.load_mapping()
    assert seeded.get("BROCHURE") == "Cuốn"

    unit_mapping.save_mapping({"USB": "Cái"})
    assert unit_mapping.seed_from_file() == 0
    assert unit_mapping.load_mapping() == {"USB": "Cái"}


def test_get_mapping_returns_saved_pairs(client, empty_mapping):
    unit_mapping.save_mapping({"BROCHURE": "Cuốn", "USB": "Cái"})
    response = client.get("/api/unit-mapping")
    assert response.status_code == 200
    assert response.json() == {"BROCHURE": "Cuốn", "USB": "Cái"}


def test_put_mapping_persists_to_database(client, empty_mapping):
    response = client.put(
        "/api/unit-mapping",
        json={"mapping": {"TÚI KRAFT": "Túi", "BÚT CHÌ": "Cây"}},
    )
    assert response.status_code == 200
    assert response.json() == {"TÚI KRAFT": "Túi", "BÚT CHÌ": "Cây"}
    assert unit_mapping.load_mapping() == {"TÚI KRAFT": "Túi", "BÚT CHÌ": "Cây"}


def test_put_mapping_rejects_blank_values(client, empty_mapping):
    unit_mapping.save_mapping({"USB": "Cái"})
    response = client.put("/api/unit-mapping", json={"mapping": {"USB": "   "}})
    assert response.status_code == 400
    assert unit_mapping.load_mapping() == {"USB": "Cái"}
