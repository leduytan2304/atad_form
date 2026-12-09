import io
import re
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import delete, select

from app.database import Base, SessionLocal, engine
from app.main import app
from app.models import DeliveryEvidenceImage, Department
from app.services import evidence, storage

NAME_RE = re.compile(
    r"^\d{2}gio-\d{2}phut-\d{2}giay_\d{2}ngay-\d{2}thang-\d{4}nam(-\d+)?\.(jpg|png)$"
)


def make_png(color=(200, 30, 30)) -> bytes:
    output = io.BytesIO()
    Image.new("RGB", (40, 30), color).save(output, format="PNG")
    return output.getvalue()


@pytest.fixture(scope="module", autouse=True)
def database():
    Base.metadata.create_all(bind=engine)


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client


def clear_evidence():
    with SessionLocal() as db:
        for image in db.scalars(select(DeliveryEvidenceImage)).all():
            try:
                storage.delete_image(image.file_path)
            except Exception:
                pass
        db.execute(delete(DeliveryEvidenceImage))
        db.execute(delete(Department))
        db.commit()


@pytest.fixture(autouse=True)
def clean_evidence():
    clear_evidence()
    yield
    clear_evidence()


def create_department(client, name="Marketing"):
    response = client.post("/api/departments", json={"name": name})
    assert response.status_code == 201, response.text
    return response.json()


def upload(client, department_id, files):
    parts = [("files", (name, make_png(), "image/png")) for name in files]
    return client.post(f"/api/departments/{department_id}/images", files=parts)


def test_department_crud(client):
    created = create_department(client)
    assert created["name"] == "Marketing"
    assert created["image_count"] == 0

    listed = client.get("/api/departments").json()
    assert [item["name"] for item in listed] == ["Marketing"]

    renamed = client.put(
        f"/api/departments/{created['id']}", json={"name": "  Kinh doanh  "}
    )
    assert renamed.status_code == 200
    assert renamed.json()["name"] == "Kinh doanh"

    removed = client.delete(f"/api/departments/{created['id']}")
    assert removed.status_code == 204
    assert client.get("/api/departments").json() == []


def test_department_name_rejects_blank_and_duplicate(client):
    create_department(client, "Marketing")
    assert client.post("/api/departments", json={"name": "   "}).status_code == 422
    assert client.post("/api/departments", json={"name": "marketing"}).status_code == 409


def test_upload_creates_image_and_serves_file(client):
    department = create_department(client)
    response = upload(client, department["id"], ["one.png"])
    assert response.status_code == 201, response.text
    image = response.json()[0]
    assert NAME_RE.match(image["file_name"]), image["file_name"]
    assert image["file_name"].endswith(".jpg")
    assert image["file_type"] == "JPG"
    assert image["file_size"] > 0
    assert image["url"].endswith(
        f"/api/departments/{department['id']}/images/{image['id']}/file"
    )
    assert datetime.fromisoformat(image["created_at"]).tzinfo is not None

    listed = client.get(f"/api/departments/{department['id']}/images").json()
    assert [item["id"] for item in listed] == [image["id"]]

    file_response = client.get(image["url"])
    assert file_response.status_code == 200
    assert file_response.headers["content-type"].startswith("image/")
    assert len(file_response.content) > 0


def test_upload_multiple_files_keeps_unique_names(client):
    department = create_department(client)
    response = upload(client, department["id"], ["a.png", "b.png", "c.png"])
    assert response.status_code == 201, response.text
    names = [item["file_name"] for item in response.json()]
    assert len(names) == 3
    assert len(set(names)) == 3
    assert all(NAME_RE.match(name) for name in names)


def test_upload_failure_leaves_no_record(client, monkeypatch):
    department = create_department(client)

    def fail(*args, **kwargs):
        raise RuntimeError("S3 down")

    monkeypatch.setattr("app.routers.departments.storage.save_image_at", fail)
    response = upload(client, department["id"], ["a.png"])
    assert response.status_code == 502
    assert client.get(f"/api/departments/{department['id']}/images").json() == []


def test_upload_rejects_non_image(client):
    department = create_department(client)
    response = client.post(
        f"/api/departments/{department['id']}/images",
        files=[("files", ("evil.txt", b"not an image", "text/plain"))],
    )
    assert response.status_code == 400
    assert client.get(f"/api/departments/{department['id']}/images").json() == []


def add_image(department_id, name, created_at, key):
    with SessionLocal() as db:
        image = DeliveryEvidenceImage(
            department_id=department_id,
            file_name=name,
            file_path=key,
            file_type="JPG",
            file_size=10,
            created_at=created_at,
        )
        db.add(image)
        db.commit()
        db.refresh(image)
        return image.id


def test_images_sort_by_created_at_and_filter_by_name(client):
    department = create_department(client)
    other = create_department(client, "Kho")
    base = datetime(2026, 12, 1, 8, 0, 0)
    oldest = add_image(department["id"], "09gio-15phut-42giay_11ngay-12thang-2026nam.jpg", base, "evidence/a.jpg")
    middle = add_image(department["id"], "14gio-25phut-14giay_10ngay-12thang-2026nam.jpg", base + timedelta(hours=1), "evidence/b.jpg")
    newest = add_image(department["id"], "10gio-00phut-00giay_12ngay-12thang-2026nam.jpg", base + timedelta(hours=2), "evidence/c.jpg")
    add_image(other["id"], "20gio-00phut-00giay_12ngay-12thang-2026nam.jpg", base + timedelta(hours=3), "evidence/d.jpg")

    desc = client.get(f"/api/departments/{department['id']}/images?order=desc").json()
    assert [item["id"] for item in desc] == [newest, middle, oldest]

    asc = client.get(f"/api/departments/{department['id']}/images?order=asc").json()
    assert [item["id"] for item in asc] == [oldest, middle, newest]

    filtered = client.get(f"/api/departments/{department['id']}/images?q=14GIO").json()
    assert [item["id"] for item in filtered] == [middle]

    assert client.get("/api/departments").json()[0]["image_count"] == 3


def test_delete_image_removes_file_and_record(client):
    department = create_department(client)
    image = upload(client, department["id"], ["one.png"]).json()[0]
    with SessionLocal() as db:
        row = db.get(DeliveryEvidenceImage, image["id"])
        key = row.file_path
    assert storage.read_image(key) is not None

    assert (
        client.delete(f"/api/departments/{department['id']}/images/{image['id']}").status_code
        == 204
    )
    assert client.get(f"/api/departments/{department['id']}/images").json() == []
    assert storage.read_image(key) is None


def test_delete_department_removes_all_images_and_files(client):
    department = create_department(client)
    upload(client, department["id"], ["a.png", "b.png"])
    with SessionLocal() as db:
        keys = [row.file_path for row in db.scalars(select(DeliveryEvidenceImage)).all()]
    assert len(keys) == 2

    assert client.delete(f"/api/departments/{department['id']}").status_code == 204
    with SessionLocal() as db:
        assert db.scalars(select(DeliveryEvidenceImage)).all() == []
    for key in keys:
        assert storage.read_image(key) is None


def test_images_are_isolated_by_department(client):
    first = create_department(client, "Marketing")
    second = create_department(client, "Kho")
    image = upload(client, first["id"], ["one.png"]).json()[0]

    assert [item["id"] for item in client.get(f"/api/departments/{second['id']}/images").json()] == []
    missing = client.get(f"/api/departments/{second['id']}/images/{image['id']}/file")
    assert missing.status_code == 404


def test_build_file_name_adds_suffix_when_second_repeats():
    moment = datetime(2026, 12, 10, 14, 25, 14, tzinfo=timezone(timedelta(hours=7)))
    first = evidence.build_file_name(moment, ".jpg", set())
    assert first == "14gio-25phut-14giay_10ngay-12thang-2026nam.jpg"

    taken = {first}
    second = evidence.build_file_name(moment, ".jpg", taken)
    assert second == "14gio-25phut-14giay_10ngay-12thang-2026nam-2.jpg"
    taken.add(second)
    assert evidence.build_file_name(moment, ".jpg", taken).endswith("-3.jpg")
