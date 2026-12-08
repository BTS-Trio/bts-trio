import copy
import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from fastapi import HTTPException
from fastapi.testclient import TestClient
from server.main import app
from server import team_research


class RadarSourceTests(unittest.TestCase):
    def setUp(self):
        self.actual = json.loads(team_research.TAE_RADAR_SNAPSHOT.read_text(encoding='utf-8'))

    def request(self, *, reviewed=None, unavailable=False, missing_file=False):
        with TemporaryDirectory() as directory:
            path = Path(directory)/'missing.json' if missing_file else team_research.TAE_RADAR_SNAPSHOT
            with patch.object(team_research,'TAE_RADAR_SNAPSHOT',path), patch.object(
                team_research,'read_records',side_effect=HTTPException(503) if unavailable else None,
                return_value=reviewed or []
            ):
                return TestClient(app).get('/api/radar')

    def test_actual_snapshot_keeps_every_candidate_and_explicitly_warns_on_db_failure(self):
        response = self.request(unavailable=True)
        self.assertEqual(response.status_code,200)
        data = response.json()
        expected = self.actual['records']+self.actual.get('reentries',[])
        self.assertEqual({row['id'] for row in data['records']},{row['id'] for row in expected})
        self.assertEqual(data['database_state'],'unavailable')
        self.assertEqual(data['data_source_counts'],{'database':0,'json':len(expected)})
        self.assertTrue(data['warnings'])
        self.assertTrue(data['human_review_required'])

    def test_db_candidate_precedes_snapshot_without_duplicate_and_retains_status(self):
        row=copy.deepcopy(self.actual['records'][0]);row['status']='resolved'
        data=self.request(reviewed=[row]).json()
        matched=[record for record in data['records'] if record['id']==row['id']]
        self.assertEqual(len(matched),1)
        self.assertEqual(matched[0]['data_source'],'database')
        self.assertEqual(matched[0]['status'],'resolved')
        self.assertEqual(data['database_state'],'connected')
        self.assertEqual(data['data_source_counts']['database'],1)
        self.assertTrue(data['human_review_required'])

    def test_dismissed_db_candidate_is_not_reintroduced_from_snapshot(self):
        row=copy.deepcopy(self.actual['records'][0]);row['status']='dismissed'
        data=self.request(reviewed=[row]).json()
        self.assertNotIn(row['id'],[record['id'] for record in data['records']])

    def test_missing_snapshot_keeps_available_database_and_warns(self):
        row=copy.deepcopy(self.actual['records'][0])
        data=self.request(reviewed=[row],missing_file=True).json()
        self.assertEqual(len(data['records']),1)
        self.assertTrue(data['warnings'])
        self.assertEqual(data['data_source_counts'],{'database':1,'json':0})

    def test_both_sources_unavailable_is_failure_not_empty_success(self):
        self.assertEqual(self.request(unavailable=True,missing_file=True).status_code,503)

    def test_reentry_preserves_all_three_original_observations(self):
        row=copy.deepcopy(self.actual['reentries'][0])
        data=self.request(reviewed=[row]).json()
        record=next(record for record in data['records'] if record['id']==row['id'])
        for field in ('last_ranked','previous','current'):
            self.assertEqual(record[field],row[field])
        self.assertEqual(record['data_source'],'database')


if __name__=='__main__':
    unittest.main()
