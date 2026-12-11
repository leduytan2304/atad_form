import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.database import Base, SessionLocal, engine
from app.main import app, seed
from app.models import SampleDataCard

DEFAULT_CARDS = [
    {
        "name": "Thông tin người nhận",
        "lines": [
            {"label": "Người nhận", "value": "Duy Nhân - 0984644654"},
            {
                "label": "Địa chỉ",
                "value": "99 Nguyễn Thị Minh Khai, Phường Bến Thành, TP. Hồ Chí Minh",
            },
        ],
    },
    {
        "name": "Thông tin công ty",
        "lines": [
            {"label": "Tên công ty", "value": "CÔNG TY CỔ PHẦN KẾT CẤU THÉP ATAD"},
            {"label": "MST", "value": "1100641143"},
            {
                "label": "Địa chỉ",
                "value": "Số 595, Ấp Giồng Lớn, Xã Mỹ Hạnh, Tỉnh Tây Ninh, Việt Nam",
            },
            {"label": "Email nhận", "value": "nhan.le@atad.vn"},
        ],
    },
]


@pytest.fixture(scope="module", autouse=True)
def database():
    Base.metadata.create_all(bind=engine)


@pytest.fixture()
def clean_cards():
    def clear():
        with SessionLocal() as db:
            db.execute(delete(SampleDataCard))
            db.commit()

    clear()
    yield
    clear()


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client


def test_seed_creates_two_default_cards(client, clean_cards):
    seed(sample_data_created=True)
    response = client.get("/api/sample-data")
    assert response.status_code == 200
    cards = response.json()
    assert [
        {"name": card["name"], "lines": card["lines"]} for card in cards
    ] == DEFAULT_CARDS


def test_head_request_allowed_for_uptime_monitor(client, clean_cards):
    # Các dịch vụ monitor (Better Stack, Render, ...) thường ping bằng HEAD.
    response = client.head("/api/sample-data")
    assert response.status_code == 200
    assert response.content == b""


def test_seed_does_not_restore_deleted_cards(client, clean_cards):
    seed(sample_data_created=True)
    for card in client.get("/api/sample-data").json():
        assert client.delete(f"/api/sample-data/{card['id']}").status_code == 204

    seed(sample_data_created=False)
    assert client.get("/api/sample-data").json() == []


def test_create_card_preserves_line_order(client, clean_cards):
    payload = {
        "name": "Thông tin giao hàng",
        "lines": [
            {"label": "Người nhận", "value": "Chị Lan"},
            {"label": "Điện thoại", "value": "0901234567"},
            {"label": "Địa chỉ", "value": "Quận 1, TP.HCM"},
        ],
    }
    response = client.post("/api/sample-data", json=payload)
    assert response.status_code == 201
    created = response.json()
    assert created["name"] == payload["name"]
    assert created["lines"] == payload["lines"]

    listed = client.get("/api/sample-data").json()
    assert [card["lines"] for card in listed if card["id"] == created["id"]] == [
        payload["lines"]
    ]


def test_update_card_replaces_name_and_lines(client, clean_cards):
    created = client.post(
        "/api/sample-data",
        json={
            "name": "Mục cũ",
            "lines": [{"label": "A", "value": "1"}],
        },
    ).json()

    updated = client.put(
        f"/api/sample-data/{created['id']}",
        json={
            "name": "Mục mới",
            "lines": [
                {"label": "B", "value": "2"},
                {"label": "C", "value": "3"},
            ],
        },
    )
    assert updated.status_code == 200
    assert updated.json()["name"] == "Mục mới"
    assert updated.json()["lines"] == [
        {"label": "B", "value": "2"},
        {"label": "C", "value": "3"},
    ]


def test_delete_card(client, clean_cards):
    created = client.post(
        "/api/sample-data",
        json={"name": "Tạm", "lines": [{"label": "A", "value": "1"}]},
    ).json()

    assert client.delete(f"/api/sample-data/{created['id']}").status_code == 204
    assert all(card["id"] != created["id"] for card in client.get("/api/sample-data").json())


def test_create_rejects_blank_values(client, clean_cards):
    assert (
        client.post(
            "/api/sample-data",
            json={"name": "   ", "lines": [{"label": "A", "value": "1"}]},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/sample-data",
            json={"name": "Hợp lệ", "lines": [{"label": "  ", "value": "1"}]},
        ).status_code
        == 422
    )
    assert (
        client.post("/api/sample-data", json={"name": "Hợp lệ", "lines": []}).status_code
        == 422
    )
