import copy
import unittest
from contextlib import contextmanager

from scripts import radar_candidate_sync as radar
from scripts import sync_collected_to_db as sync
from scripts.import_json_to_db import collect
from server.test_db_sync import Connection, Result


class CandidateConnection(Connection):
    def __init__(self, candidates=(), corrupt_links=False):
        super().__init__()
        self.candidates = {r[0]: r for r in candidates}
        self.links = set()
        self.corrupt_links = corrupt_links

    @contextmanager
    def transaction(self):
        candidates, links = copy.deepcopy(self.candidates), self.links.copy()
        try:
            with super().transaction():
                yield
        except Exception:
            self.candidates, self.links = candidates, links
            raise

    def execute(self, sql, params=None):
        if sql == radar.SELECT:
            return Result([r for r in self.candidates.values()
                           if r[0] in params[0] or r[4]['current']['evidence_id'] in params[1]])
        if sql == radar.UPSERT:
            self.candidates[params[0]] = (*params[:4], params[4].obj)
            return Result()
        if sql == radar.LINK:
            self.links.add(params)
            return Result()
        if sql.startswith('SELECT candidate_id,record_id'):
            return Result([] if self.corrupt_links else [r for r in self.links if r[0] in params[0]])
        return super().execute(sql, params)


class CandidateSyncTests(unittest.TestCase):
    def setUp(self):
        self.rows, skipped = collect(['chart'])
        self.assertEqual(skipped, [])
        self.candidates = radar.load_candidates()

    def test_all_actual_candidates_have_matching_sources(self):
        self.assertGreater(len(self.candidates), 0)
        index = {r[0]: r for r in self.rows}
        for candidate in self.candidates:
            radar.prepare(candidate, index)
        with self.assertRaisesRegex(ValueError, 'candidate_evidence_missing'):
            radar.prepare(self.candidates[0], {})

    def test_preview_writes_nothing_and_apply_reads_back_sources(self):
        conn = CandidateConnection()
        preview = sync.synchronize(conn, self.rows, candidates=self.candidates)
        self.assertEqual(conn.writes, 0)
        self.assertEqual(conn.candidates, {})
        self.assertFalse(preview['candidate_readback_verified'])
        result = sync.synchronize(conn, self.rows, apply=True, candidates=self.candidates)
        self.assertTrue(result['readback_verified'])
        self.assertTrue(result['candidate_readback_verified'])
        self.assertEqual(len(conn.candidates), len(self.candidates))
        reentry = next(c for c in self.candidates if c.get('type') == 'reentry')
        self.assertEqual(len([link for link in conn.links if link[0] == reentry['id']]), 3)
        writes = conn.writes
        again = sync.synchronize(conn, self.rows, apply=True, candidates=self.candidates)
        self.assertEqual(conn.writes, writes)
        self.assertEqual(again['changed_count'], 0)

    def test_manual_candidate_and_dismissal_are_preserved(self):
        c = self.candidates[0]
        rid, title, reason, body = radar.prepare(c, {r[0]: r for r in self.rows})
        manual = ('MANUAL', 'Manually reviewed', reason, 'dismissed', {k: v for k, v in body.items() if k != 'detector'})
        conn = CandidateConnection([manual])
        result = sync.synchronize(conn, self.rows, apply=True, candidates=[c])
        self.assertEqual(result['manual_candidates_preserved'], 1)
        self.assertEqual(conn.candidates, {'MANUAL': manual})
        conn = CandidateConnection([(rid, title, reason, 'dismissed', body)])
        sync.synchronize(conn, self.rows, apply=True, candidates=[c | {'reason': 'Updated observation description'}])
        self.assertEqual(conn.candidates[rid][3], 'dismissed')

    def test_readback_failure_rolls_back_metadata_and_candidates_together(self):
        conn = CandidateConnection(corrupt_links=True)
        with self.assertRaisesRegex(ValueError, 'candidate_readback_mismatch'):
            sync.synchronize(conn, self.rows, apply=True, candidates=self.candidates)
        self.assertEqual(conn.rows, {})
        self.assertEqual(conn.candidates, {})
        self.assertEqual(conn.links, set())


if __name__ == '__main__':
    unittest.main()
