from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health():
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_unbuilt_endpoint_returns_501():
    r = client.get("/api/v1/admin/dashboard")
    assert r.status_code == 501
