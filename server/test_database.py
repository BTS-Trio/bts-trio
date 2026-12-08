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


class DatabaseReadTests(unittest.TestCase):
    def setUp(self):
        database.clear_cache()

    def tearDown(self):
        database.clear_cache()

    def test_overlay_uses_json_without_database(self):
        payload = {"status": "ok", "articles": [{"id": "A"}], "total_count": 1}
        with patch.dict(os.environ, {"DATABASE_URL": ""}):
            result = database.overlay(payload, "articles", "news", "published_at")
        self.assertEqual(result["articles"], [{"id": "A"}])
        self.assertEqual(result["data_source"], "json")

    def test_overlay_replaces_rows_newest_first(self):
        payload = {"status": "ok", "articles": [], "total_count": 0, "sources": {"x": 1}}
        rows = [{"id": "old", "published_at": "2026-01-01"}, {"id": "new", "published_at": "2026-12-01"}]
        with patch.object(database, "load_bodies", return_value=rows):
            result = database.overlay(payload, "articles", "news", "published_at")
        self.assertEqual([r["id"] for r in result["articles"]], ["new", "old"])
        self.assertEqual((result["total_count"], result["data_source"], result["sources"]), (2, "database", {"x": 1}))

    def test_failed_database_falls_back_and_is_cached(self):
        url = "postgresql://u:synthetic-SECRET@127.0.0.1:1/bts_trio?sslmode=disable"
        with patch.dict(os.environ, {"DATABASE_URL": url}), self.assertLogs("server.database", logging.WARNING):
            self.assertIsNone(database.load_bodies("news", timeout=2))
        with patch.dict(os.environ, {"DATABASE_URL": url}), patch("psycopg.connect") as connect:
            self.assertIsNone(database.load_bodies("news"))
            connect.assert_not_called()

    def test_routes_report_json_source_without_database(self):
        from server.main import app

        client = TestClient(app)
        with patch.dict(os.environ, {"DATABASE_URL": ""}):
            for path in ("/api/news", "/api/videos", "/api/music"):
                self.assertEqual(client.get(path).json()["data_source"], "json", path)
            import json
            from pathlib import Path

            # Bundled evidence grows as teammates add records; verify IDs, not a stale count.
            folder = Path(__file__).resolve().parent
            expected = {row['id'] for name in ('evidence.json', 'galaxy_evidence.json')
                        for row in json.loads((folder / name).read_text(encoding='utf-8-sig'))}
            response = client.get("/api/evidence")
            self.assertEqual(response.status_code, 200)
            self.assertEqual({row['id'] for row in response.json()}, expected)


@unittest.skipUnless(TEST_URL, "BTS_TRIO_TEST_DATABASE_URL not set")
class RealDatabaseReadTests(unittest.TestCase):
    """Run after scripts/import_json_to_db.py --apply on the test database."""

    def test_routes_read_database_rows(self):
        import json
        from pathlib import Path
        from server.main import app

        root = Path(__file__).resolve().parent.parent
        database.clear_cache()
        client = TestClient(app)
        with patch.dict(os.environ, {"DATABASE_URL": TEST_URL}):
            for path, key, file in (("/api/news", "articles", "bts_news.json"),
                                    ("/api/videos", "videos", "bts_videos.json"),
                                    ("/api/music", "albums", "bts_music.json")):
                body = client.get(path).json()
                expected = json.loads((root / "public/data" / file).read_text(encoding="utf-8"))[key]
                self.assertEqual(body["data_source"], "database", path)
                self.assertEqual([r["id"] for r in body[key]], [r["id"] for r in expected], path)
            evidence = client.get("/api/evidence").json()
            self.assertEqual(len(evidence), 7)
            self.assertEqual(client.get("/api/evidence/G-01").json()["title"], "Dynamite")
        database.clear_cache()


class DatabaseUrlTests(unittest.TestCase):
    def test_paste_slips_are_cleaned(self):
        clean = "postgresql://u:p@db.example:5432/bts_trio?sslmode=require"
        for raw in (clean, f"'{clean}'", f'"{clean}"', f"DATABASE_URL='{clean}'", f"  DATABASE_URL={clean}\n"):
            with patch.dict(os.environ, {"DATABASE_URL": raw}):
                self.assertEqual(database.database_url(), clean, raw)

    def test_causes_are_classified_without_secrets(self):
        cases = {
            "postgresql://u:Pw%1x@127.0.0.1:1/bts_trio": "invalid_url",
            "postgresql://u:p@127.0.0.1:1/bts_trio?ssl_mode=require": "invalid_url",
            "postgresql://u:p@127.0.0.1:1/bts_trio?sslmode=disable": "connection_failed",
        }
        for url, expected in cases.items():
            database.clear_cache()
            with patch.dict(os.environ, {"DATABASE_URL": url}), self.assertLogs("server.database", logging.WARNING) as logs:
                result = database.status(timeout=2)
            self.assertEqual(result["reason"], expected, url)
            self.assertNotIn("Pw%1x", repr(result) + "".join(logs.output))
            self.assertIn(database.HINTS[expected], result["hint"])
