import copy
import json
import unittest
from unittest.mock import patch
from pathlib import Path
from .impact_metadata import bundled_impact_metadata, supplement_impact_metadata

class ImpactMetadataTests(unittest.TestCase):
    def setUp(self):
        self.original = bundled_impact_metadata()['IMPACT-01']
        self.record = {key: self.original[key] for key in ('id','title','kind','url','event_date')}
        self.record.update(human_review='pending', review_status='source_checked')

    def test_missing_context_reaches_catalog_without_claiming_activity_date_or_approval(self):
        result = supplement_impact_metadata(self.record, self.original)
        self.assertEqual(result['reference_year'], '2021')
        self.assertEqual(result['source_type'], 'official')
        self.assertEqual(result['publication_date'], '2021-03-05')
        self.assertIsNone(result['event_date'])
        self.assertEqual(result['human_review'], 'pending')
        self.assertEqual(result['impact_metadata_source'], 'repository')
        self.assertNotIn('reference_year', self.record)

    def test_existing_database_context_and_review_always_win(self):
        row = {**self.record, 'reference_year':'2020', 'methodology':'DB checked method',
               'human_review':'approved', 'revision':4}
        result = supplement_impact_metadata(row, self.original)
        for key in ('reference_year','methodology','human_review','revision'):
            self.assertEqual(result[key], row[key])

    def test_different_identity_or_source_is_never_supplemented(self):
        for key, value in [('kind','chart'),('id','OTHER'),('title','Other title'),
                           ('url','https://example.org/'),('url','')]:
            row={**self.record,key:value}
            self.assertEqual(supplement_impact_metadata(row,self.original),row)

    def test_non_context_fields_are_not_copied(self):
        original={**self.original, 'human_review':'approved','rank':1,'event_date':'2021-03-05'}
        result=supplement_impact_metadata(self.record,original)
        self.assertEqual(result['human_review'],'pending')
        self.assertIsNone(result['event_date'])
        self.assertNotIn('rank',result)

    def test_both_primary_announcements_have_explicit_non_statistical_context(self):
        records=bundled_impact_metadata()
        for key,year,publication in [('IMPACT-01','2021','2021-03-05'),('IMPACT-02','2024','2024-04-22')]:
            row=records[key]
            self.assertEqual(row['reference_year'],year)
            self.assertEqual(row['publication_date'],publication)
            self.assertEqual(row['source_type'],'official')
            self.assertIn('정량 지표 아님',row['metric_type'])
            self.assertIsNone(row['event_date'])
            self.assertTrue(row['url'].startswith('https://www.unicef.org/'))

    def test_catalog_projects_context_for_bundled_and_matching_database_records(self):
        from .search_catalog import catalog
        for db_rows in (None, [{**self.original, 'reference_year':None,
                               'methodology':'DB checked method', 'human_review':'approved'}]):
            with patch('server.search_catalog.metadata_documents',return_value=[]), \\
                 patch('server.search_catalog.served_activities',return_value={'records':[]}), \\
                 patch('server.search_catalog.load_radar_evidence',return_value=[]):
                rows,_=catalog(db_result=(db_rows,'not_configured' if db_rows is None else 'connected'))
            result=next(row for row in rows if row['id']=='IMPACT-01')
            self.assertEqual(result['reference_year'],'2021')
            self.assertEqual(result['source_type'],'official')
            self.assertEqual(result['publication_date'],'2021-03-05')
            self.assertIsNone(result['event_date'])
            self.assertEqual(result['human_review'],'pending' if db_rows is None else 'approved')
            if db_rows is not None:
                self.assertEqual(result['methodology'],'DB checked method')

if __name__=='__main__':unittest.main()
