"""Regression checks for DB data dates and separate collection-run dates."""
import unittest
from unittest.mock import patch

from server import database


class ArchiveDateTests(unittest.TestCase):
    def test_database_date_uses_latest_instant_not_string_order(self):
        payload = {"articles": [], "last_updated": "2026-12-03T00:00:00Z",
                   "last_successful_fetch_at": "2026-12-03T00:00:00Z", "status": "partial"}
        rows = [{"id": "a", "collected_at": "2026-12-07T09:00:00+09:00"},
                {"id": "b", "collected_at": "2026-12-07T01:00:00Z"},
                {"id": "c", "collected_at": "invalid"}]
        with patch.object(database, "load_bodies", return_value=rows):
            result = database.overlay(payload, "articles", "news", "published_at")
        self.assertEqual(result["data_last_collected_at"], "2026-12-07T01:00:00+00:00")
        self.assertEqual(result["last_updated"], result["data_last_collected_at"])
        self.assertEqual(result["file_last_updated"], payload["last_updated"])
        self.assertEqual(result["last_successful_fetch_at"], payload["last_successful_fetch_at"])
        self.assertEqual(result["status"], "partial")
        self.assertNotIn("data_last_collected_at", payload)

    def test_missing_or_invalid_database_dates_do_not_invent_a_date(self):
        for stamp in (None, "invalid", "2026-12-07T01:00:00"):
            with self.subTest(stamp=stamp), patch.object(database, "load_bodies", return_value=[{"id": "a", "collected_at": stamp}]):
                result = database.overlay({"last_updated": "old"}, "articles", "news", "published_at")
                self.assertNotIn("data_last_collected_at", result)
                self.assertEqual(result["last_updated"], "old")

    def test_json_fallback_keeps_its_own_dates(self):
        payload = {"last_updated": "2026-12-03T00:00:00Z", "articles": []}
        with patch.object(database, "load_bodies", return_value=None):
            self.assertEqual(database.overlay(payload, "articles", "news", "published_at"),
                             {**payload, "data_source": "json"})


if __name__ == "__main__":
    unittest.main()
