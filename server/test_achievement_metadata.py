import unittest
from contextlib import contextmanager
from datetime import datetime, timezone
from unittest.mock import patch

from server.catalog_database import read_catalog
from server.search_catalog import catalog


class AchievementMetadataTests(unittest.TestCase):
    def read_body(self, body):
        class Connection:
            def execute(self, sql):
                return [('AWD', 'Candidate', 'reference', 'Official', 'https://example.org/award',
                         body, 1, datetime(2026, 12, 8, tzinfo=timezone.utc), None)]

        @contextmanager
        def connection(**kwargs):
            yield Connection()

        with patch('server.database.is_configured', return_value=True), patch('server.database.connect', connection):
            rows, state = read_catalog()
        self.assertEqual(state, 'connected')
        return rows[0]

    def test_db_award_fields_reach_catalog_without_private_fields(self):
        row = self.read_body({'kind': 'grammy', 'award_year': 2026, 'award_result': 'nominee',
                              'award_date': '2026-11-16', 'award_category': 'Best Video',
                              'private_note': 'not-public'})
        self.assertEqual(row['award_year'], '2026')
        self.assertEqual(row['award_result'], 'nominee')
        self.assertNotIn('private_note', row)
        result, _ = catalog(db_result=([row], 'connected'))
        actual = next(r for r in result if r['id'] == 'AWD')
        self.assertEqual(actual['event_date'], '2026-11-16')
        self.assertEqual(actual['award_year'], '2026')

    def test_invalid_award_metadata_is_not_exposed(self):
        row = self.read_body({'kind': 'grammy', 'award_year': True, 'award_result': {'secret': 'x'},
                              'award_date': '2026-02-31', 'award_category': ['invalid']})
        for field in ('award_year', 'award_result', 'award_date', 'award_category'):
            self.assertNotIn(field, row)


if __name__ == '__main__':
    unittest.main()
