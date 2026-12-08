import copy
import io
import json
import unittest
from contextlib import contextmanager, redirect_stdout
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from scripts import sync_collected_to_db as sync


class Result(list):
    def fetchone(self):
        return self[0]


class Connection:
    def __init__(self, rows=(), corrupt_readback=False):
        self.rows = {row[0]: tuple(row[1:]) for row in rows}
        self.writes = 0
        self.reads = 0
        self.corrupt_readback = corrupt_readback

    @contextmanager
    def transaction(self):
        before = copy.deepcopy(self.rows)
        try:
            yield
        except Exception:
            self.rows = before
            raise

    def execute(self, sql, params=None):
        if sql.startswith('SET LOCAL'):
            return Result()
        if 'pg_try_advisory_xact_lock' in sql:
            return Result([(True,)])
        if sql.startswith('SELECT id,title'):
            self.reads += 1
            if self.corrupt_readback and self.reads > 1:
                return Result()
            return Result([(rid, *self.rows[rid]) for rid in params[0] if rid in self.rows])
        if sql == sync.UPSERT:
            self.writes += 1
            self.rows[params[0]] = (*params[1:5], params[5].obj)
            return Result([(1,)])
        raise AssertionError('Unexpected query')


class SyncTests(unittest.TestCase):
    row = ('CHART-TEST', 'Test chart', 'chart', 'Test source', 'https://example.org', {'rank': 1})

    def test_preview_does_not_write(self):
        conn = Connection()
        result = sync.synchronize(conn, [self.row])
        self.assertEqual(conn.writes, 0)
        self.assertEqual(result['new_count'], 1)
        self.assertFalse(result['readback_verified'])

    def test_new_and_changed_rows_are_verified_and_second_run_is_unchanged(self):
        conn = Connection()
        self.assertEqual(sync.synchronize(conn, [self.row], apply=True)['new_count'], 1)
        self.assertEqual(sync.synchronize(conn, [self.row], apply=True)['unchanged_count'], 1)
        self.assertEqual(conn.writes, 1)
        updated = (*self.row[:-1], {'rank': 2})
        result = sync.synchronize(conn, [updated], apply=True)
        self.assertEqual(result['changed_count'], 1)
        self.assertTrue(result['readback_verified'])

    def test_failed_readback_rolls_back_and_keeps_previous_records(self):
        conn = Connection([self.row], corrupt_readback=True)
        with self.assertRaisesRegex(ValueError, 'readback_mismatch'):
            sync.synchronize(conn, [(*self.row[:-1], {'rank': 2})], apply=True)
        self.assertEqual(conn.rows[self.row[0]][-1], {'rank': 1})

    def test_duplicate_input_cannot_write(self):
        conn = Connection()
        with self.assertRaises(ValueError):
            sync.synchronize(conn, [self.row, self.row], apply=True)
        self.assertEqual(conn.writes, 0)

    def test_failure_report_does_not_contain_connection_secret(self):
        with TemporaryDirectory() as directory:
            target = Path(directory) / 'report.json'
            output = io.StringIO()
            with patch.object(sync, 'source_states', return_value={'news': 'ok'}), \
                 patch.object(sync, 'collect', return_value=([self.row], [])), \
                 patch.object(sync.database, 'is_configured', return_value=True), \
                 patch.object(sync.database, 'connect', side_effect=RuntimeError('TOP-SECRET')), \
                 redirect_stdout(output):
                self.assertEqual(sync.main(['--report', str(target)]), 1)
            self.assertNotIn('TOP-SECRET', target.read_text() + output.getvalue())
            self.assertEqual(json.loads(target.read_text())['status'], 'failed')

    def test_retry_only_for_temporary_connection_error(self):
        from psycopg import OperationalError
        attempts = []

        @contextmanager
        def connect(**kwargs):
            attempts.append(1)
            if len(attempts) == 1:
                raise OperationalError('synthetic temporary failure')
            yield Connection()

        with TemporaryDirectory() as directory, \
             patch.object(sync, 'source_states', return_value={'news': 'partial'}), \
             patch.object(sync, 'collect', return_value=([self.row], [])), \
             patch.object(sync.database, 'is_configured', return_value=True), \
             patch.object(sync.database, 'connect', connect), patch.object(sync.time, 'sleep'), \
             redirect_stdout(io.StringIO()):
            target = Path(directory) / 'report.json'
            self.assertEqual(sync.main(['--apply', '--report', str(target)]), 0)
            result = json.loads(target.read_text())
        self.assertEqual(result['attempts'], 2)
        self.assertEqual(result['collection_status']['news'], 'partial')


if __name__ == '__main__':
    unittest.main()
