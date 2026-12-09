import copy
import json
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from scripts.check_catalog_regression import snapshot, compare
from server.main import app
from server.search_catalog import catalog


class CatalogRegressionTests(unittest.TestCase):
    def setUp(self):
        self.rows = catalog(db_result=(None, 'not_configured'))[0]
        self.before = snapshot(self.rows)

    def test_real_catalog_and_http_projection_preserve_existing_fields(self):
        with patch('server.search_catalog.read_catalog', return_value=(None, 'not_configured')):
            response = TestClient(app).get('/api/search/catalog')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(compare(self.before, snapshot(response.json()))['status'], 'passed')
        dynamite = self.before['records']['BTS-CHT-025']['weekly']
        self.assertEqual(len(dynamite), 32)
        self.assertEqual(dynamite['2021-04-10'], 30)

    def test_detects_previous_missing_nested_chart_history_bug(self):
        rows = copy.deepcopy(self.rows)
        next(row for row in rows if row['id'] == 'BTS-CHT-025').pop('chart_history')
        result = compare(self.before, snapshot(rows))
        self.assertEqual(result['status'], 'review_required')
        self.assertEqual(len([r for r in result['changes_to_review'] if r['part'] == 'weekly']), 32)

    def test_same_count_with_replaced_id_is_not_success(self):
        rows = copy.deepcopy(self.rows)
        removed = rows[0]['id']
        rows[0]['id'] = 'TEST-REPLACEMENT'
        result = compare(self.before, snapshot(rows))
        self.assertEqual(result['before_count'], result['after_count'])
        self.assertIn(removed, result['removed_ids'])
        self.assertEqual(result['status'], 'review_required')

    def test_source_loss_rank_change_and_database_fallback_need_review(self):
        rows = copy.deepcopy(self.rows)
        row = next(row for row in rows if row['id'] == 'BTS-CHT-025')
        row['url'] = ''
        row['source_url'] = ''
        row['chart_history']['positions'][0] = 99
        row['data_source'] = 'json'
        old = copy.deepcopy(self.before)
        old['records'][row['id']]['data_source'] = 'database'
        result = compare(old, snapshot(rows))
        self.assertEqual(result['status'], 'review_required')
        self.assertTrue(any(r['part'] == 'weekly' and r['reason'] == 'changed' for r in result['changes_to_review']))
        self.assertTrue(any(r['part'] == 'data_source' for r in result['changes_to_review']))

    def test_additions_and_new_weeks_do_not_claim_old_data_lost(self):
        rows = copy.deepcopy(self.rows)
        row = next(row for row in rows if row['id'] == 'BTS-CHT-025')
        row['chart_history']['positions'].append(31)
        row['chart_history']['end_date'] = '2021-04-17'
        if 'dates' in row['chart_history']:
            row['chart_history']['dates'].append('2021-04-17')
        rows.append({'id':'TEST-NEW','title':'가정한 검사 자료','kind':'chart','url':'https://example.org/'})
        self.assertEqual(compare(self.before, snapshot(rows))['status'], 'passed')

    def test_empty_failed_duplicate_and_credentials_are_not_no_work(self):
        self.assertEqual(compare(self.before, snapshot([]))['status'], 'review_required')
        for value in ({'detail':'not authorized'}, [self.rows[0], self.rows[0]],
                      [{'id':'TEST-SECRET','url':'https://user:password@example.org/'}]):
            with self.assertRaises(ValueError):
                snapshot(value)

    def test_explicit_dates_preserve_missing_weeks_without_inventing_observations(self):
        row = {'id': 'TEST-GAPS', 'chart_history': {
            'start_date': '2021-06-05', 'end_date': '2021-06-19',
            'dates': ['2021-06-05', '2021-06-19'], 'positions': [1, 5]}}
        self.assertEqual(snapshot([row])['records']['TEST-GAPS']['weekly'],
                         {'2021-06-05': 1, '2021-06-19': 5})
        for dates in (['2021-06-05'], ['2021-06-05', '2021-06-05'],
                      ['2021-06-19', '2021-06-05'], ['2021-06-05', '2021-06-18']):
            bad = copy.deepcopy(row)
            bad['chart_history']['dates'] = dates
            with self.assertRaises(ValueError):
                snapshot([bad])

    def test_snapshot_does_not_copy_article_text_private_notes_or_secret_values(self):
        row = {'id':'TEST-SAFE','title':'공개 제목','kind':'news','record':'원문 본문 복사 금지',
               'private_note':'private','api_key':'not-for-output','url':'https://example.org/'}
        text = json.dumps(snapshot([row]), ensure_ascii=False)
        for value in ('공개 제목','원문 본문 복사 금지','private','not-for-output'):
            self.assertNotIn(value, text)

    def test_missing_summary_and_corrupt_snapshot_are_not_success(self):
        rows = copy.deepcopy(self.rows)
        rows[0].pop('record')
        self.assertEqual(compare(self.before, snapshot(rows))['status'], 'review_required')
        broken = copy.deepcopy(self.before)
        broken['records'][next(iter(broken['records']))]['weekly'] = []
        with self.assertRaises(ValueError):
            compare(self.before, broken)


if __name__ == '__main__':
    unittest.main()
