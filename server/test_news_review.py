import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from server.main import app
from server.news_review import news_record
from server.research_core import ResearchStore


class NewsReviewTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path = Path(self.temp.name) / 'review.sqlite3'
        self.row = {'id':'NEWS-example', 'title':'<b>검사용 제목</b>', 'publisher':'가상 매체',
                    'published_at':'2026-12-04T00:00:00Z', 'url':'https://example.org/news',
                    'summary':'ARTICLE_BODY_MUST_NOT_BE_COPIED', 'source_verified':True}
        self.env = patch.dict(os.environ, {'BTS_TRIO_RESEARCH_DB':str(self.path)})
        self.env.start(); self.addCleanup(self.env.stop)
        self.archive = patch('server.research_api.served_archive',return_value={'articles':[self.row]})
        self.archive.start(); self.addCleanup(self.archive.stop)
        self.client = TestClient(app)

    def draft(self):
        response = self.client.post('/api/research/news/NEWS-example/draft')
        self.assertEqual(response.status_code,200)
        return response.json()['draft']

    def test_only_saved_metadata_is_imported_and_remains_unverified(self):
        draft = self.draft()
        store = ResearchStore(self.path)
        record = store.get('record','NEWS-example')
        self.assertFalse(record['source_verified'])
        self.assertEqual(record['title'],'검사용 제목')
        self.assertNotIn('ARTICLE_BODY_MUST_NOT_BE_COPIED',str(record)+draft['text'])
        self.assertIn('기사 본문과 사건의 사실 여부는 사람이 따로 확인',draft['text'])
        self.draft()
        self.assertEqual(store.status()['records'],1)

    def test_unknown_or_remote_article_cannot_enter_review(self):
        self.assertEqual(self.client.post('/api/research/news/NEWS-missing/draft').status_code,404)
        remote = TestClient(app,client=('203.0.113.10',123))
        self.assertEqual(remote.get('/api/research/news').status_code,403)
        self.assertEqual(remote.post('/api/research/news/NEWS-example/draft').status_code,403)
        self.assertEqual(self.client.post('/api/research/news/NEWS-example/draft',headers={'Origin':'https://other.example'}).status_code,403)

    def test_both_approvals_are_required_and_export_label_is_accurate(self):
        draft = self.draft(); store = ResearchStore(self.path)
        self.assertEqual(len(store.draft_review_packet(draft['id'])['blockers']),2)
        store.review('draft',draft['id'],'approved','가상 검수자','자동검사에서만 쓰는 가상 승인')
        self.assertFalse(store.draft_review_packet(draft['id'])['ready_to_export'])
        with self.assertRaises(ValueError):store.export_draft(draft['id'])
        store.review('record','NEWS-example','approved','가상 검수자','가상 자료 대조','https://example.org/news','짧은 가상 확인 구절')
        self.assertTrue(store.draft_review_packet(draft['id'])['ready_to_export'])
        result = self.client.get('/api/research/drafts/'+draft['id']+'/export').json()
        self.assertEqual(result['status'],'approved')
        self.assertEqual(store.get('draft',draft['id'])['status'],'pending')

    def test_updated_source_invalidates_old_draft_and_review(self):
        draft = self.draft(); store = ResearchStore(self.path)
        store.review('record','NEWS-example','approved','가상 검수자','가상 검사','https://example.org/news','짧은 가상 구절')
        store.review('draft',draft['id'],'approved','가상 검수자','가상 검사')
        self.row['title'] = '검사용 바뀐 제목'
        self.draft()
        result = self.client.get('/api/research/drafts/'+draft['id']+'/review').json()
        self.assertFalse(result['ready_to_export'])
        self.assertFalse(result['sources'][0]['matches_draft'])
        self.assertEqual(result['sources'][0]['review']['decision'],'stale_review')
        self.assertEqual(self.client.get('/api/research/drafts/'+draft['id']+'/export').status_code,422)

    def test_invalid_dates_and_unsafe_urls_are_not_accepted(self):
        with self.assertRaises(ValueError):news_record({**self.row,'published_at':'unknown'})
        with self.assertRaises(ValueError):news_record({**self.row,'url':'javascript:alert(1)'})


if __name__ == '__main__':unittest.main()
