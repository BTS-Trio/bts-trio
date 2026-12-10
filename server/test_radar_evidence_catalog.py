import copy
import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from fastapi.testclient import TestClient
from scripts.check_catalog_regression import snapshot, compare
from server.main import app
from server.search_catalog import catalog
from server.radar_evidence import load_radar_evidence, SOURCE, RADAR


class RadarEvidenceCatalogTests(unittest.TestCase):
    def setUp(self):
        self.raw=json.loads(SOURCE.read_text(encoding='utf-8-sig'))
        self.radar=json.loads(RADAR.read_text(encoding='utf-8'))
        self.required={row[key]['id'] for row in self.radar['records']+self.radar.get('reentries',[])
                       for key in ('last_ranked','previous','current') if row.get(key)}

    def test_every_file_candidate_observation_has_working_detail_and_original_url(self):
        with patch('server.search_catalog.read_catalog',return_value=(None,'not_configured')):
            with patch('server.search_catalog.load_radar_evidence',return_value=[]):
                primary={row['id']:row for row in catalog()[0]}
            client=TestClient(app)
            for record in load_radar_evidence():
                response=client.get('/api/search/evidence/'+record['id'])
                self.assertEqual(response.status_code,200,record['id'])
                data=response.json()
                expected=primary.get(record['id'],record)
                self.assertEqual(data['url'],expected['url'])
                self.assertEqual(data['source'],expected['source'])
                self.assertEqual(data['rank'],record['rank'])
                self.assertEqual(data['event_date'],record['week'])
                self.assertEqual(data['human_review'],'pending')
        self.assertEqual({r['id'] for r in load_radar_evidence()},self.required)

    def test_existing_catalog_records_stay_identical_and_only_missing_ids_are_added(self):
        with patch('server.search_catalog.load_radar_evidence',return_value=[]):
            before=catalog(db_result=(None,'not_configured'))[0]
        after=catalog(db_result=(None,'not_configured'))[0]
        diff=compare(snapshot(before),snapshot(after))
        self.assertEqual(diff['status'],'passed')
        self.assertEqual(set(diff['added_ids']),self.required-{r['id'] for r in before})
        self.assertEqual(len(after),len({r['id'] for r in after}))

    def test_existing_database_record_wins_without_overwriting_review_or_values(self):
        row=load_radar_evidence()[0]
        db={**row,'rank':1,'record':'DB current version','data_source':'database',
            'review_status':'approved','human_review':'approved','revision':4}
        rows,_=catalog(db_result=([db],'connected'))
        found=[r for r in rows if r['id']==row['id']]
        self.assertEqual(len(found),1)
        self.assertEqual(found[0]['rank'],1)
        self.assertEqual(found[0]['data_source'],'database')
        self.assertEqual(found[0]['revision'],4)
        self.assertEqual(found[0]['human_review'],'approved')

    def test_exit_is_preserved_without_inventing_a_numeric_rank_or_chart_summary(self):
        row=next(r for r in load_radar_evidence() if r['chart_status']=='out_of_chart')
        self.assertIsNone(row['rank'])
        self.assertEqual(row['kind'],'chart_exit')
        self.assertNotIn('peak_position',row)

    def read_with(self,raw):
        with TemporaryDirectory() as directory:
            path=Path(directory)/'source.json'
            path.write_text(json.dumps(raw,ensure_ascii=False),encoding='utf-8')
            return load_radar_evidence(path,RADAR)

    def test_inconsistent_missing_or_unsafe_source_is_rejected_without_leaking_values(self):
        for field,value in [('rank','999'),('source_url','https://user:password@example.org/')]:
            rows=copy.deepcopy(self.raw)
            next(r for r in rows if r['evidence_id'] in self.required)[field]=value
            with self.assertRaises(ValueError) as error:
                self.read_with(rows)
            self.assertNotIn('password',str(error.exception))
        with self.assertRaises(ValueError):
            self.read_with([row for row in self.raw if row['evidence_id'] not in self.required])

    def test_unavailable_source_warns_and_preserves_old_catalog(self):
        with patch('server.search_catalog.load_radar_evidence',side_effect=OSError('SECRET')):
            rows,warnings=catalog(db_result=(None,'not_configured'))
        self.assertGreater(len(rows),0)
        self.assertTrue(warnings)
        self.assertNotIn('SECRET',str(warnings))
        record=load_radar_evidence()[0]
        self.assertNotIn('checked_date',record)
        self.assertIsNone(record['verified_on'])
        self.assertNotIn('source_locator',record)


if __name__=='__main__':
    unittest.main()
