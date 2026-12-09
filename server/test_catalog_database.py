import os
import unittest
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from server.catalog_database import read_catalog, public_chart_history
from server.chart_observations import load_weekly_observations
from server.search_catalog import catalog, catalog_status
from scripts.import_json_to_db import collect, DEFAULT_SOURCES


class CatalogDatabaseTests(unittest.TestCase):
    def test_reads_current_revision_review_without_exposing_private_body(self):
        captured = []

        class Connection:
            def execute(self, sql):
                captured.append(sql)
                return [('BTS-CHT-038', 'Butter', 'chart', 'Official', 'https://example.org/chart',
                         {'chart': 'Chart', 'rank': 7, 'week': '2026-01-03',
                          'human_review': 'approved', 'private_note': 'DO-NOT-EXPOSE',
                          'chart_history': {'start_date': '2026-01-03', 'end_date': '2026-01-10',
                                            'positions': [7, 9], 'source': 'Official',
                                            'source_url': 'https://example.org/chart',
                                            'private_note': 'DO-NOT-EXPOSE'}},
                         2, datetime(2026, 1, 4, tzinfo=timezone.utc), None)]

        @contextmanager
        def connection(**kwargs):
            yield Connection()

        with patch('server.catalog_database.database.is_configured', return_value=True), \
             patch('server.catalog_database.database.connect', connection):
            rows, state = read_catalog()
        self.assertEqual(state, 'connected')
        self.assertIn('v.record_revision = r.revision', captured[0])
        self.assertIn('v.created_at DESC, v.id DESC', captured[0])
        self.assertEqual(rows[0]['review_status'], 'pending')
        self.assertEqual(rows[0]['human_review'], 'pending')
        self.assertNotIn('DO-NOT-EXPOSE', repr(rows))
        self.assertEqual(rows[0]['revision'], 2)
        self.assertEqual(rows[0]['chart_history']['positions'], [7, 9])
        self.assertEqual(rows[0]['chart_history_data_source'], 'database')

    def test_weekly_history_rejects_bad_ranges_and_unsafe_source_urls(self):
        valid = {'start_date': '2026-01-03', 'end_date': '2026-01-10',
                 'positions': [7, 9], 'source': 'Official', 'source_url': 'https://example.org/chart'}
        for changes in ({'positions': []}, {'positions': [True, 9]}, {'positions': [7, 201]},
                        {'end_date': '2026-01-11'}, {'source_url': 'javascript:alert(1)'},
                        {'source_url': 'https://user:password@example.org/chart'}):
            self.assertIsNone(public_chart_history(valid | changes))

    def test_missing_db_history_uses_matching_bundled_series_without_changing_db_review(self):
        row = {'id': 'BTS-CHT-025', 'title': 'Dynamite', 'kind': 'chart',
               'chart': 'Billboard Hot 100', 'peak_position': 1, 'weeks_on_chart': 32,
               'source': 'DB summary', 'url': 'https://example.org/summary',
               'data_source': 'database', 'revision': 5, 'review_status': 'pending', 'human_review': 'pending'}
        records, warnings = catalog(db_result=([row], 'connected'))
        selected = next(record for record in records if record['id'] == row['id'])
        self.assertEqual(len(selected['chart_history']['positions']), 32)
        self.assertEqual(selected['chart_history_data_source'], 'json')
        self.assertEqual((selected['source'], selected['revision'], selected['human_review']),
                         ('DB summary', 5, 'pending'))
        history = {'start_date': '2026-01-03', 'end_date': '2026-01-10', 'positions': [1, 2],
                   'source': 'New DB series', 'source_url': 'https://example.org/series'}
        records, _ = catalog(db_result=([row | {'chart_history': history,
                                              'chart_history_data_source': 'database'}], 'connected'))
        self.assertEqual(next(r for r in records if r['id'] == row['id'])['chart_history'], history)
        records, _ = catalog(db_result=([row | {'peak_position': 2}], 'connected'))
        self.assertNotIn('chart_history', next(r for r in records if r['id'] == row['id']))

    def test_database_row_wins_and_search_proof_lookup_keeps_the_same_id(self):
        row = {'id': 'BTS-CHT-038', 'title': 'Butter', 'kind': 'chart',
               'chart': 'Official chart', 'rank': 7, 'week': '2026-01-03',
               'source': 'Official', 'url': 'https://example.org/chart',
               'data_source': 'database', 'revision': 2, 'review_status': 'pending'}
        with patch('server.search_catalog.read_catalog', return_value=([row], 'connected')):
            records, warnings = catalog()
            self.assertFalse(warnings)
            selected = [r for r in records if r['id'] == row['id']]
            self.assertEqual(len(selected), 1)
            self.assertEqual(selected[0]['rank'], 7)
            self.assertEqual(selected[0]['event_date'], '2026-01-03')
            from server.main import app
            client = TestClient(app)
            found = client.get('/api/search/evidence/BTS-CHT-038')
            self.assertEqual(found.status_code, 200)
            self.assertEqual(found.json()['data_source'], 'database')
            status = client.get('/api/search/catalog/status').json()
            self.assertEqual(status['database_state'], 'connected')
            self.assertEqual(status['data_source_counts']['database'], 1)

    def test_weekly_database_records_preserve_the_file_evidence_and_graph(self):
        observations = load_weekly_observations(Path(__file__).resolve().parents[1])

        class Connection:
            def execute(self, sql):
                return [
                    (row['id'], row['title'], 'chart', row['source'], row['source_url'],
                     row, 1, None, None)
                    for row in observations
                ]

        @contextmanager
        def connection(**kwargs):
            yield Connection()

        with patch('server.catalog_database.database.is_configured', return_value=True), \
             patch('server.catalog_database.database.connect', connection):
            db_result = read_catalog()
        from_db = {row['id']: row for row in catalog(db_result=db_result)[0]}
        from_file = {row['id']: row for row in catalog(db_result=(None, 'not_configured'))[0]}
        for original in observations:
            record_id = original['id']
            row = from_db[record_id]
            self.assertEqual(row['data_source'], 'database')
            self.assertEqual(row['kind'], 'chart_observation')
            for field in ('event_date', 'rank', 'source_url', 'period_start', 'period_end'):
                self.assertEqual(row[field], from_file[record_id][field], f'{record_id}: {field}')
        butter_history = from_db['BTS-CHT-038']['chart_history']
        self.assertEqual(butter_history, from_file['BTS-CHT-038']['chart_history'])
        self.assertIn('CHART-BTS-164-hot-100-2021-06-05', butter_history['evidence_ids'])
        self.assertEqual(len(butter_history['positions']), 20)

    def test_failure_is_explicit_and_keeps_json_available(self):
        with patch('server.search_catalog.read_catalog', return_value=(None, 'connection_failed')):
            result = catalog_status()
        self.assertEqual(result['database_state'], 'connection_failed')
        self.assertTrue(result['warnings'])
        self.assertGreater(result['data_source_counts']['json'], 0)
        self.assertNotIn('database', result['data_source_counts'])

    def test_disconnected_database_does_not_leak_exception_text(self):
        with patch('server.catalog_database.database.is_configured', return_value=True), \
             patch('server.catalog_database.database.connect', side_effect=RuntimeError('SECRET URL')):
            with self.assertLogs('server.catalog_database', level='WARNING') as logs:
                result = read_catalog()
        self.assertEqual(result, (None, 'unknown'))
        self.assertNotIn('SECRET', repr(logs.output))

    def test_chart_award_import_is_explicit_and_unique(self):
        self.assertNotIn('chart', DEFAULT_SOURCES)
        self.assertNotIn('award', DEFAULT_SOURCES)
        rows, skipped = collect(['chart', 'award'])
        self.assertFalse(skipped)
        self.assertEqual(len(rows), len({r[0] for r in rows}))
        self.assertTrue(any(r[0].startswith('CHART-') and r[5].get('week') for r in rows))
        self.assertTrue(any(r[0] == 'BTS-N035' and r[2] == 'reference' for r in rows))


if __name__ == '__main__':
    unittest.main()
