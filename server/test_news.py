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

    def test_rss_only_never_uses_naver_even_when_credentials_exist(self):
        calls = []
        def request(url, headers=None):
            calls.append((url, headers))
            return RSS
        with patch.dict(os.environ, {"NAVER_CLIENT_ID": "test-id", "NAVER_CLIENT_SECRET": "synthetic-secret"}):
            result = news.build_news_archive(self.path, requester=request)
        self.assertEqual(len(calls), 2)
        self.assertTrue(all(url.startswith('https://news.google.com/rss/search?') and headers is None for url, headers in calls))
        self.assertEqual(result['collection_provider'], 'google_news_rss_only')
        self.assertEqual(set(result['sources']), {'GOOGLE_KR_RSS', 'GLOBAL_RSS'})
        self.assertNotIn('synthetic-secret', self.path.read_text(encoding='utf-8'))

    def test_korean_feed_uses_korean_locale_and_search_language(self):
        from urllib.parse import parse_qs, urlsplit
        calls = []
        def request(url, headers=None):
            calls.append(parse_qs(urlsplit(url).query))
            return RSS
        rows, state = news.fetch_google_rss('방탄소년단 Spring Day', requester=request, language='ko')
        self.assertEqual(calls[0]['hl'], ['ko'])
        self.assertEqual(calls[0]['gl'], ['KR'])
        self.assertEqual(calls[0]['ceid'], ['KR:ko'])
        self.assertEqual(calls[0]['q'], ['방탄소년단 Spring Day'])
        self.assertEqual(rows[0]['source_type'], 'GOOGLE_KR_RSS')
        self.assertEqual(rows[0]['search_language'], 'ko')

    def test_one_locale_failure_keeps_other_feed_and_prior_articles(self):
        news.atomic_json(self.path, {'articles': [news.article('GOOGLE_KR_RSS', 'Earlier Korean result', '', 'https://example.org/old', DATE)]})
        def request(url, headers=None):
            if 'ceid=KR%3Ako' in url: raise RuntimeError('network failure')
            return RSS
        result = news.build_news_archive(self.path, requester=request)
        self.assertEqual(result['status'], 'partial')
        self.assertEqual(result['sources']['GOOGLE_KR_RSS']['status'], 'error')
        self.assertEqual(result['sources']['GLOBAL_RSS']['status'], 'ok')
        self.assertEqual(result['total_count'], 2)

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
        self.assertEqual(second["status"], "ok")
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
