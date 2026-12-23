import unittest
from fastapi.testclient import TestClient
from app.main import create_app
from tests.postgres_fixture import isolated_postgres

class HealthTest(unittest.TestCase):
    def test_health_and_protected_api(self):
        with isolated_postgres():
            with TestClient(create_app()) as client:
                r=client.get("/health")
                self.assertEqual(r.status_code,200)
                self.assertEqual(r.json()["database"],"postgresql")
                self.assertEqual(client.get("/api/v1/admin/dashboard").status_code,401)
                self.assertEqual(client.get("/api/v1/openapi.json").status_code,200)
