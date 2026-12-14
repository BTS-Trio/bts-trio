"""Real PostgreSQL checks, restricted to a disposable loopback test database."""
import os
from pathlib import Path
import unittest
from unittest.mock import patch
from urllib.parse import urlsplit

from .research_core import ResearchStore, digest
from .pipeline import run_job

TEST_URL = os.environ.get('BTS_TRIO_TEST_POSTGRES_URL', '')


@unittest.skipUnless(TEST_URL, 'Disposable PostgreSQL test database not configured')
class PostgresIntegrationTests(unittest.TestCase):
    def setUp(self):
        target = urlsplit(TEST_URL)
        if target.hostname not in {'127.0.0.1', 'localhost'} or target.path != '/bts_review_test':
            raise RuntimeError('Refusing to run integration tests outside disposable localhost/bts_review_test')
        self.env = patch.dict(os.environ, {'DATABASE_URL':TEST_URL, 'BTS_TRIO_RESEARCH_BACKEND':'postgres'})
        self.env.start()
        self.addCleanup(self.env.stop)
        from .database import connect
        with connect() as db:
            db.execute((Path(__file__).parent.parent/'db/postgresql/004_hosted_research.sql').read_text(encoding='utf-8'))
            db.execute('TRUNCATE bts_review.draft_versions, bts_review.versions, bts_review.records, '
                       'bts_review.reviews, bts_review.audit, bts_review.drafts, '
                       'bts_review.candidates, bts_review.jobs RESTART IDENTITY')
        self.store = ResearchStore()
        self.row = {'id':'PG-QA', 'title':'Postgres synthetic fixture',
                    'url':'https://example.org/pg-qa', 'record':'Not a news claim'}
        self.store.import_records([self.row], {'type':'synthetic_test'})

    def approve(self, draft):
        self.store.review('record','PG-QA','approved','QA','Fixture',
                          'https://example.org/pg-qa','Synthetic excerpt')
        self.store.review('draft',draft['id'],'approved','QA','Fixture')

    def test_persist_approval_edit_reopen_reapprove_retract(self):
        draft = self.store.make_draft(['PG-QA'])
        self.approve(draft)
        reopened = ResearchStore()
        self.assertEqual(reopened.status()['storage'], 'shared_postgres')
        self.assertEqual(reopened.export_draft(draft['id'])['status'], 'approved')
        self.assertEqual(len(reopened.public_approved()), 1)
        packet = reopened.edit_draft(draft['id'],'Corrected fixture','Corrected text [PG-QA]',
                                     'QA','Correction test',digest(draft))
        self.assertEqual(packet['review']['decision'], 'stale_review')
        self.assertEqual(ResearchStore().public_approved(), [])
        reopened.review('draft',draft['id'],'approved','QA','Rechecked fixture')
        self.assertEqual(ResearchStore().public_approved()[0]['title'], 'Corrected fixture')
        reopened.review('draft',draft['id'],'rejected','QA','Retraction test')
        self.assertEqual(ResearchStore().public_approved(), [])
        self.assertTrue(any(row['event']=='draft_corrected' for row in reopened.audit_log()))

    def test_import_rollback_versions_and_evidence_invalidation(self):
        draft = self.store.make_draft(['PG-QA'])
        self.approve(draft)
        with self.assertRaises(ValueError):
            self.store.import_records([{**self.row,'record':'Must roll back'},
                {'id':'BAD','title':'Invalid','url':'javascript:alert(1)'}], {'type':'synthetic_test'})
        self.assertEqual(ResearchStore().get('record','PG-QA')['record'], 'Not a news claim')
        self.store.import_records([{**self.row,'record':'Changed'}], {'type':'synthetic_test'})
        self.assertEqual(ResearchStore().public_approved(), [])
        with self.assertRaises(ValueError):
            ResearchStore().export_draft(draft['id'])
        self.assertEqual(self.store.latest_review('record','PG-QA')['decision'], 'stale_review')

    def test_bootstrap_detector_and_jobs_use_shared_store(self):
        job = run_job(self.store)
        self.assertEqual(job['status'], 'completed')
        self.assertEqual(ResearchStore().status()['counts']['jobs'], 1)
        self.assertGreater(len(self.store.search('Butter')), 0)
        self.assertEqual(len(self.store.detect()), len(self.store.detect()))


if __name__ == '__main__':
    unittest.main()
