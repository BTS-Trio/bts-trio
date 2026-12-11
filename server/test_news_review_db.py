import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from server.research_api import router
from server.research_core import ResearchStore


class SharedNewsReviewTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path = Path(self.temp.name) / 'review.sqlite3'
        env = patch.dict(os.environ, {'BTS_TRIO_RESEARCH_DB': str(self.path),
                                     'BTS_TRIO_ENABLE_HOSTED_RESEARCH': '0',
                                     'BTS_TRIO_RESEARCH_BACKEND': 'sqlite'})
        env.start(); self.addCleanup(env.stop)
        self.old = {'id': 'NEWS-old', 'title': '���� ���� �ڷ�', 'publisher': '�˻�� ��ü',
                    'published_at': '2026-12-10T00:00:00Z', 'url': 'https://example.org/old'}
        self.new = {**self.old, 'id': 'NEWS-new', 'title': 'DB�� ���� ������ �ڷ�',
                    'published_at': '2026-12-11T01:00:00Z', 'url': 'https://example.org/new',
                    'summary': 'DO_NOT_IMPORT_ARTICLE_BODY', 'source_verified': True}
        archive = patch('server.research_api.served_archive', return_value={'articles': [self.old]})
        archive.start(); self.addCleanup(archive.stop)
        app = FastAPI(); app.include_router(router)
        self.client = TestClient(app)
        self.app = app

    def test_latest_db_item_can_be_listed_and_drafted_without_approval(self):
        with patch('server.database.load_bodies', return_value=[self.old, self.new]):
            records = self.client.get('/api/research/news').json()['records']
            self.assertEqual([r['id'] for r in records], ['NEWS-new', 'NEWS-old'])
            response = self.client.post('/api/research/news/NEWS-new/draft')
        self.assertEqual(response.status_code, 200)
        packet = response.json()
        self.assertFalse(packet['ready_to_export'])
        record = ResearchStore(self.path).get('record', 'NEWS-new')
        self.assertFalse(record['source_verified'])
        self.assertNotIn('DO_NOT_IMPORT_ARTICLE_BODY', str(record) + packet['draft']['text'])

    def test_unavailable_db_falls_back_to_same_file_for_list_and_draft(self):
        with patch('server.database.load_bodies', return_value=None):
            records = self.client.get('/api/research/news').json()['records']
            self.assertEqual([r['id'] for r in records], ['NEWS-old'])
            self.assertEqual(self.client.post('/api/research/news/NEWS-old/draft').status_code, 200)
            self.assertEqual(self.client.post('/api/research/news/NEWS-new/draft').status_code, 404)

    def test_remote_access_remains_blocked_before_reading_database(self):
        remote = TestClient(self.app, client=('203.0.113.10', 1234))
        with patch('server.database.load_bodies') as read:
            self.assertEqual(remote.get('/api/research/news').status_code, 403)
            self.assertEqual(remote.post('/api/research/news/NEWS-new/draft').status_code, 403)
            read.assert_not_called()


if __name__ == '__main__':
    unittest.main()
