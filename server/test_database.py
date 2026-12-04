import logging
import os
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from server import database

# A real PostgreSQL is used only when this variable is set (e.g. a local test DB).
TEST_URL = os.environ.get("BTS_TRIO_TEST_DATABASE_URL", "").strip()


class DatabaseStatusTests(unittest.TestCase):
    def test_not_configured_without_url(self):
        with patch.dict(os.environ, {"DATABASE_URL": ""}):
            self.assertEqual(database.status(), {"configured": False, "connected": False})

    def test_failed_connection_hides_url_and_password(self):
        url = "postgresql://synthetic_user:synthetic-SECRET@127.0.0.1:1/bts_trio?sslmode=disable"
        with patch.dict(os.environ, {"DATABASE_URL": url}), self.assertLogs("server.database", logging.WARNING) as logs:
            result = database.status(timeout=2)
        self.assertEqual(result["configured"], True)
        self.assertEqual(result["connected"], False)
        text = repr(result) + "\n".join(logs.output)
        for secret in ("synthetic-SECRET", "synthetic_user", "127.0.0.1"):
            self.assertNotIn(secret, text)

    def test_ssl_is_required_by_default(self):
        captured = {}

        class FakeConnection:
            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

        def fake_connect(url, **options):
            captured.update(options)
            return FakeConnection()

        with patch.dict(os.environ, {"DATABASE_URL": "postgresql://u@db.example/bts_trio"}), \
                patch("psycopg.connect", fake_connect):
            with database.connect():
                pass
        self.assertEqual(captured["sslmode"], "require")

    def test_status_route(self):
        from server.main import app

        with patch.dict(os.environ, {"DATABASE_URL": ""}):
            body = TestClient(app).get("/api/db/status").json()
        self.assertEqual(body, {"configured": False, "connected": False})


@unittest.skipUnless(TEST_URL, "BTS_TRIO_TEST_DATABASE_URL not set")
class RealDatabaseTests(unittest.TestCase):
    def test_schema_ready_on_real_database(self):
        with patch.dict(os.environ, {"DATABASE_URL": TEST_URL}):
            result = database.status()
        self.assertTrue(result["connected"], result)
        self.assertTrue(result["schema_ready"], result)


if __name__ == "__main__":
    unittest.main()
