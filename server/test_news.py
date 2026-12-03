"""Offline cases for actual provider contracts, data loss and URL/text boundaries."""
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient
from server.main import app
from server import news

DATE = "Tue, 01 Dec 2026 10:00:00 +0900"
RSS = b'''<rss><channel><item><title>BTS new music - Example Press</title><link>https://news.google.com/rss/articles/abc</link><pubDate>Tue, 01 Dec 2026 01:00:00 GMT</pubDate><source>Example Press</source></item></channel></rss>'''


class NewsTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path = Path(self.temp.name) / "archive.json"

    def test_naver_real_endpoint_encoding_and_credential_boundary(self):
        calls = []
        def request(url, headers=None):
            calls.append((url, headers))
            return json.dumps({"items": [{"title": "<b>Butter</b> &amp; BTS", "description": "<script>bad()</script>short", "originallink": "https://example.org/a?utm_source=x", "pubDate": DATE}]}).encode()
        with patch.dict(os.environ, {"NAVER_CLIENT_ID": "test-id", "NAVER_CLIENT_SECRET": "synthetic-secret"}):
            rows, status = news.fetch_naver_news("BTS & Butter", 5, request)
        self.assertTrue(calls[0][0].startswith("https://openapi.naver.com/v1/search/news.json?"))
        self.assertIn("query=BTS+%26+Butter", calls[0][0])
        self.assertNotIn("synthetic-secret", calls[0][0])
        self.assertEqual(rows[0]["title"], "Butter & BTS")
        self.assertEqual(rows[0]["summary"], "short")
        self.assertEqual(rows[0]["url"], "https://example.org/a")
        self.assertNotIn("synthetic-secret", json.dumps([rows, status]))

    def test_google_endpoint_publisher_time_and_no_invented_summary(self):
        calls = []
        def request(url, headers=None):
            calls.append(url)
            return RSS
        rows, state = news.fetch_google_rss(requester=request)
        self.assertTrue(calls[0].startswith("https://news.google.com/rss/search?"))
        self.assertEqual(rows[0]["title"], "BTS new music")
        self.assertEqual(rows[0]["publisher"], "Example Press")
        self.assertEqual(rows[0]["published_at"], "2026-12-01T01:00:00+00:00")
        self.assertEqual(rows[0]["summary"], "")
        self.assertEqual(rows[0]["url_kind"], "google_news_link")

    def test_invalid_urls_dates_and_entity_xml_are_rejected(self):
        for url in ["javascript:alert(1)", "https://user:password@example.org/a", ""]:
            self.assertIsNone(news.article("test", "BTS", "", url, DATE))
        self.assertIsNone(news.article("test", "BTS", "", "https://example.org", "yesterday"))
        with self.assertRaises(ValueError):
            news.fetch_google_rss(requester=lambda *args: b'<!DOCTYPE rss [<!ENTITY x "test">]><rss/>')
        with self.assertRaises(ValueError):
            news.fetch_google_rss(requester=lambda *args: b'<html/>')

    def test_feed_preview_preserves_supplied_description_and_safe_image(self):
        raw = RSS.replace(b'<rss>', b'<rss xmlns:media="http://search.yahoo.com/mrss/">').replace(
            b'</item>', b'<description>&lt;b&gt;Supplied description&lt;/b&gt;&lt;script&gt;bad()&lt;/script&gt;</description><media:thumbnail url="https://example.org/photo.jpg?utm_source=test"/></item>')
        rows, _ = news.fetch_google_rss(requester=lambda *args: raw)
        self.assertEqual(rows[0]['summary'], 'Supplied description')
        self.assertEqual(rows[0]['image_url'], 'https://example.org/photo.jpg')
        self.assertFalse(rows[0]['source_verified'])

    def test_feed_preview_rejects_unsafe_image_without_losing_article(self):
        raw = RSS.replace(b'</item>', b'<enclosure type="image/jpeg" url="javascript:alert(1)"/></item>')
        rows, _ = news.fetch_google_rss(requester=lambda *args: raw)
        self.assertEqual(len(rows), 1)
        self.assertNotIn('image_url', rows[0])

    def test_cross_provider_deduplication_and_latest_first(self):
        a = news.article("KR_NEWS", "BTS music news", "", "https://example.org/a?utm_campaign=x", DATE)
        b = news.article("GLOBAL_RSS", "BTS music news", "", "https://news.google.com/rss/articles/a", DATE)
        c = news.article("KR_NEWS", "Other headline", "", "https://example.org/b", "Wed, 02 Dec 2026 01:00:00 GMT")
        rows = news.deduplicate([a, b, c])
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0]["title"], "Other headline")
        self.assertEqual(set(rows[1]["sources"]), {"KR_NEWS", "GLOBAL_RSS"})

    def test_provider_failure_preserves_previous_articles_and_success_time(self):
        previous = {"articles": [news.article("test", "BTS old news", "", "https://example.org/old", DATE)], "last_updated": "old-time", "last_successful_fetch_at": "old-success"}
        news.atomic_json(self.path, previous)
        with patch.dict(os.environ, {"NAVER_CLIENT_ID": "", "NAVER_CLIENT_SECRET": ""}):
            result = news.build_news_archive(self.path, requester=lambda *args: (_ for _ in ()).throw(RuntimeError("sensitive-error")))
        self.assertEqual(result["total_count"], 1)
        self.assertEqual(result["status"], "error")
        self.assertEqual(result["last_successful_fetch_at"], "old-success")
        self.assertNotIn("sensitive-error", self.path.read_text(encoding="utf-8"))

    def test_rss_only_then_repeat_has_no_duplicate_and_no_false_approval(self):
        with patch.dict(os.environ, {"NAVER_CLIENT_ID": "", "NAVER_CLIENT_SECRET": ""}):
            first = news.build_news_archive(self.path, requester=lambda *args: RSS)
            second = news.build_news_archive(self.path, requester=lambda *args: RSS)
        self.assertEqual(second["total_count"], first["total_count"])
        self.assertEqual(second["status"], "partial")
        self.assertEqual(second["articles"][0]["review_status"], "unreviewed")
        self.assertFalse(second["articles"][0]["source_verified"])
        self.assertFalse(second["complete_discography_verified"])

    def test_empty_feed_does_not_erase_prior_data(self):
        news.atomic_json(self.path, {"articles": [news.article("test", "BTS previous", "", "https://example.org/old", DATE)]})
        with patch.dict(os.environ, {"NAVER_CLIENT_ID": "", "NAVER_CLIENT_SECRET": ""}):
            result = news.build_news_archive(self.path, requester=lambda *args: b'<rss><channel/></rss>')
        self.assertEqual(result["total_count"], 1)
        self.assertEqual(result["fetched_count"], 0)

    def test_catalog_is_not_two_songs_or_claimed_complete(self):
        result = news.build_song_catalog(output=Path(self.temp.name) / "songs.json")
        titles = {s["title"] for s in result["songs"]}
        self.assertGreater(len(titles), 100)
        self.assertTrue({"Dynamite", "Butter", "Spring Day"}.issubset(titles))
        self.assertFalse(result["complete_discography_verified"])

    def test_api_reads_archive_without_calling_external_sources(self):
        news.atomic_json(self.path, {"articles": [], "total_count": 0, "status": "partial"})
        with patch.object(news, "ARCHIVE", self.path), patch.object(news, "request_bytes", side_effect=AssertionError("API must not fetch live")):
            with TestClient(app) as client:
                response = client.get("/api/news")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["articles"], [])


if __name__ == "__main__":
    unittest.main()
