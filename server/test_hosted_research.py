"""Access, correction and publication regressions; synthetic records only."""
import importlib
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from server.research_core import ResearchStore, digest
from server.research_api import router
from server.research_postgres import Connection


class HostedResearchTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path = Path(self.temp.name) / 'qa.sqlite3'
        self.store = ResearchStore(self.path)
        self.row = {'id': 'QA-ONLY', 'title': 'Synthetic fixture',
                    'url': 'https://example.org/qa', 'record': 'Not a news claim'}
        self.store.import_records([self.row], {'type': 'test_only'})

    def approve(self, draft):
        self.store.review('record', 'QA-ONLY', 'approved', 'QA', 'Fixture only',
                          'https://example.org/qa', 'Synthetic fixture')
        self.store.review('draft', draft['id'], 'approved', 'QA', 'Fixture only')

    def client(self, authenticated=False):
        app = FastAPI()
        @app.middleware('http')
        async def mark(request: Request, call_next):
            request.state.preview_authenticated = authenticated
            return await call_next(request)
        app.include_router(router)
        return TestClient(app, base_url='https://review.example', client=('198.51.100.8', 5000))

    def test_correction_invalidates_approval_and_keeps_versions(self):
        draft = self.store.make_draft(['QA-ONLY'])
        self.approve(draft)
        self.assertEqual(len(self.store.public_approved()), 1)
        packet = self.store.edit_draft(draft['id'], 'Corrected', 'Corrected fixture [QA-ONLY]',
                                      'QA', 'Test correction', digest(draft))
        self.assertEqual(packet['review']['decision'], 'stale_review')
        self.assertFalse(packet['ready_to_export'])
        self.assertEqual(self.store.public_approved(), [])
        with self.store.connect() as db:
            self.assertEqual(db.execute('SELECT count(*) FROM draft_versions').fetchone()[0], 2)
        with self.assertRaises(ValueError):
            self.store.edit_draft(draft['id'], 'Old', 'Old', 'QA', 'Stale', digest(draft))
        self.store.review('draft', draft['id'], 'approved', 'QA', 'Rechecked fixture')
        self.assertEqual(self.store.public_approved()[0]['title'], 'Corrected')
        reopened = ResearchStore(self.path)
        self.assertEqual(reopened.public_approved()[0]['text'], 'Corrected fixture [QA-ONLY]')

    def test_stale_review_is_rejected_and_prior_decision_remains(self):
        draft = self.store.make_draft(['QA-ONLY'])
        self.approve(draft)
        with self.assertRaises(ValueError):
            self.store.review('draft', draft['id'], 'rejected', 'QA', 'Stale screen', expected_hash='0'*64)
        self.assertEqual(self.store.latest_review('draft', draft['id'])['decision'], 'approved')

    def test_source_change_removes_publication_and_blocks_old_draft_edit(self):
        draft = self.store.make_draft(['QA-ONLY'])
        self.approve(draft)
        self.store.import_records([{**self.row, 'record': 'Changed fixture'}], {'type': 'test_only'})
        self.assertEqual(self.store.public_approved(), [])
        with self.assertRaises(ValueError):
            self.store.edit_draft(draft['id'], 'Title', 'Text', 'QA', 'Test', digest(draft))

    def test_public_payload_omits_reviewer_notes_and_quotes(self):
        draft = self.store.make_draft(['QA-ONLY'])
        self.assertEqual(self.store.public_approved(), [])
        self.approve(draft)
        article = self.store.public_approved()[0]
        self.assertEqual(set(article), {'id', 'title', 'text', 'review_status', 'sources'})
        self.store.review('draft', draft['id'], 'rejected', 'QA', 'Fixture retraction')
        self.assertEqual(self.store.public_approved(), [])

    def test_remote_access_denied_even_with_spoofed_loopback_header(self):
        with patch.dict(os.environ, {'BTS_TRIO_ENABLE_HOSTED_RESEARCH': '1', 'BTS_TRIO_RESEARCH_BACKEND': 'postgres'}):
            client = self.client()
            self.assertEqual(client.get('/api/research/status', headers={'X-Forwarded-For':'127.0.0.1'}).status_code, 401)
            self.assertEqual(client.post('/api/research/sync', json={}).status_code, 401)

    def test_hosted_mutations_require_exact_https_origin(self):
        with patch.dict(os.environ, {'BTS_TRIO_ENABLE_HOSTED_RESEARCH': '1', 'BTS_TRIO_RESEARCH_BACKEND': 'postgres'}):
            client = self.client(True)
            for headers in ({}, {'Origin':'https://evil.example'}, {'Origin':'http://review.example'},
                            {'Origin':'https://review.example','Sec-Fetch-Site':'cross-site'}):
                self.assertEqual(client.post('/api/research/sync', json={}, headers=headers).status_code, 403)
            with patch('server.research_api.store_instance', return_value=self.store):
                r = client.post('/api/research/search', json={'question':'QA-ONLY'},
                                headers={'Origin':'https://review.example'})
                self.assertEqual(r.status_code, 200)
                self.assertIn('QA-ONLY', r.json()['record_hashes'])

    def test_shared_store_required_no_hosted_sqlite_fallback(self):
        with patch.dict(os.environ, {'BTS_TRIO_ENABLE_HOSTED_RESEARCH':'1','BTS_TRIO_RESEARCH_BACKEND':'sqlite'}):
            self.assertEqual(self.client(True).get('/api/research/status').status_code, 503)
        with patch.dict(os.environ, {'BTS_TRIO_RESEARCH_BACKEND':'postgres'}), patch('server.research_postgres.connect', side_effect=RuntimeError('unavailable')):
            with self.assertRaises(RuntimeError):
                ResearchStore()

    def test_hosted_review_requires_seen_entity_hash(self):
        with patch.dict(os.environ, {'BTS_TRIO_ENABLE_HOSTED_RESEARCH':'1','BTS_TRIO_RESEARCH_BACKEND':'postgres'}):
            payload = {'entity_type':'record','entity_id':'QA-ONLY','decision':'rejected','reviewer':'QA','note':'Fixture'}
            r = self.client(True).post('/api/research/reviews', json=payload, headers={'Origin':'https://review.example'})
            self.assertEqual(r.status_code, 422)

    def test_postgres_translation_preserves_parameters_and_ordering(self):
        from unittest.mock import Mock
        raw = Mock()
        db = Connection(raw)
        db.execute('SELECT body FROM reviews WHERE entity_id=? ORDER BY rowid DESC LIMIT 1', ('QA',))
        self.assertEqual(raw.execute.call_args.args, ('SELECT body FROM reviews WHERE entity_id=%s ORDER BY seq DESC LIMIT 1', ('QA',)))
        db.execute('INSERT OR REPLACE INTO candidates VALUES(?,?)', ('QA','{}'))
        self.assertIn('ON CONFLICT(id) DO UPDATE', raw.execute.call_args.args[0])


class PublicMiddlewareTests(unittest.TestCase):
    def test_public_read_and_team_login_remain_separate(self):
        import server.main as main
        values = {'BTS_TRIO_PREVIEW_PASSWORD':'test-fixture-password', 'BTS_TRIO_PUBLIC_READ':'1',
                  'BTS_TRIO_ENABLE_HOSTED_RESEARCH':'0', 'BTS_TRIO_RESEARCH_BACKEND':'sqlite',
                  'BTS_TRIO_RESEARCH_DB':str(Path(tempfile.gettempdir())/'unused-review-fixture.sqlite3')}
        try:
            with patch.dict(os.environ, values):
                module = importlib.reload(main)
                client = TestClient(module.app)
                self.assertEqual(client.get('/api/health').status_code, 200)
                self.assertEqual(client.get('/api/search/catalog/status').status_code, 200)
                self.assertEqual(client.get('/approved-research').status_code, 200)
                self.assertEqual(client.get('/research-workbench').status_code, 401)
                self.assertEqual(client.get('/api/research/audit').status_code, 401)
                self.assertEqual(client.get('/api/db/status').status_code, 401)
                self.assertEqual(client.get('/api/health', auth=('team','wrong')).status_code, 200)
                self.assertEqual(client.get('/research-workbench', auth=('team','wrong')).status_code, 401)
                self.assertEqual(client.get('/research-workbench', auth=('team','test-fixture-password')).status_code, 200)
                r = client.post('/api/search', json={'question':'QA-ONLY','mode':'llm'})
                self.assertEqual(r.status_code, 403)
                self.assertEqual(r.json()['detail'], 'authentication_required')
                r = client.post('/api/search', json={'question':'QA-ONLY','mode':'extract'})
                self.assertEqual(r.status_code, 200)
        finally:
            importlib.reload(main)


if __name__ == '__main__':
    unittest.main()
