import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from server.knowledge import build_index, make_index, retrieve
from server.main import app
from experiments.heum_agent import lab


def document(identifier, title, record, kind='music', **extra):
    return {'id':identifier,'title':title,'record':record,'kind':kind,'source':'Synthetic test',
            'url':'https://example.org/source','date':'2026-12-01','review_status':'pending',**extra}


class KnowledgeTests(unittest.TestCase):
    def setUp(self):
        self.rows = [document('MUSIC-golden','GOLDEN','Jung Kook GOLDEN Seven Standing Next to You',track_titles=['Seven','Standing Next to You']),
                     document('MUSIC-butter','Butter','Butter song'),
                     document('MUSIC-butterfly','Butterfly','Butterfly song'),
                     document('NEWS-1','BTS new report','수집 기사 제목: BTS new report',kind='news'),
                     document('VIDEO-1','BTS new video','공식 채널 영상 제목 BTS new video',kind='video')]
        self.index = make_index(self.rows)

    def test_album_and_korean_alias(self):
        for q in ['GOLDEN 수록곡은?', '골든 수록곡은?']:
            self.assertEqual(retrieve(q,self.index)[0]['id'],'MUSIC-golden')

    def test_similar_titles_do_not_match(self):
        self.assertEqual([r['id'] for r in retrieve('Butter',self.index)],['MUSIC-butter'])

    def test_unknown_entity_is_not_filled_with_generic_album(self):
        self.assertEqual(retrieve('zzzzmissing 수록곡',self.index),[])
        self.assertEqual(retrieve('메탈리카 수록곡',self.index),[])

    def test_source_scope(self):
        self.assertEqual([r['kind'] for r in retrieve('BTS 최근 영상',self.index)],['video'])
        self.assertEqual([r['kind'] for r in retrieve('BTS 최근 기사',self.index)],['news'])

    def test_database_index_rebuild_is_idempotent(self):
        import sqlite3
        from contextlib import closing
        with tempfile.TemporaryDirectory() as directory:
            path, dbpath = Path(directory)/'index.json', Path(directory)/'index.db'
            with patch('server.knowledge.metadata_documents',return_value=self.rows):
                first=build_index(path,dbpath)
                second=build_index(path,dbpath)
            self.assertEqual(first['fingerprint'],second['fingerprint'])
            with closing(sqlite3.connect(dbpath)) as db:
                self.assertEqual(db.execute('SELECT count(*) FROM knowledge').fetchone()[0],5)
                self.assertTrue(json.loads(db.execute('SELECT vector FROM knowledge LIMIT 1').fetchone()[0]))

    def test_extract_api_has_no_llm_call(self):
        with patch('server.knowledge_api.load_index',return_value=self.index),patch.object(lab,'call_openai',side_effect=AssertionError('paid call forbidden')):
            response=TestClient(app).post('/api/collected-search',json={'question':'GOLDEN 수록곡은?'})
        self.assertEqual(response.status_code,200)
        self.assertFalse(response.json()['generated_by_llm'])
        self.assertIn('[MUSIC-golden]',response.json()['answer'])

    def test_paid_generation_requires_local_configuration(self):
        with patch.dict(os.environ,{'BTS_TRIO_ENABLE_AI':'','OPENAI_API_KEY':'','OPENAI_MODEL':''}):
            r=TestClient(app).post('/api/collected-search',json={'question':'GOLDEN 수록곡','mode':'llm'})
            self.assertEqual(r.json()['detail'],'live_disabled')
        remote=TestClient(app,client=('203.0.113.8',12345))
        self.assertEqual(remote.post('/api/collected-search',json={'question':'GOLDEN','mode':'llm'}).status_code,403)

    def test_readiness_explains_disabled_and_ready_without_secrets(self):
        with patch.dict(os.environ,{'BTS_TRIO_ENABLE_AI':'','OPENAI_API_KEY':'','OPENAI_MODEL':''}):
            data=TestClient(app).get('/api/collected-search/config').json()
            self.assertFalse(data['available'])
            self.assertEqual(data['reason'],'live_disabled')
        with patch.dict(os.environ,{'BTS_TRIO_ENABLE_AI':'1','OPENAI_API_KEY':'synthetic-private-key','OPENAI_MODEL':'synthetic'}):
            response=TestClient(app).get('/api/collected-search/config')
            self.assertTrue(response.json()['available'])
            self.assertNotIn('synthetic-private-key',response.text)
            self.assertEqual(TestClient(app,client=('203.0.113.8',12345)).get('/api/collected-search/config').json()['reason'],'local_only')

    def test_unknown_generated_citations_are_withheld(self):
        with patch.dict(os.environ,{'BTS_TRIO_ENABLE_AI':'1','OPENAI_API_KEY':'synthetic-key','OPENAI_MODEL':'synthetic'}),patch('server.knowledge_api.load_index',return_value=self.index),patch.object(lab,'call_openai',return_value={'status':'completed','output':[{'type':'message','content':[{'type':'output_text','text':'Unsupported result [FAKE-1]'}]}]}) as model:
            result=TestClient(app).post('/api/collected-search',json={'question':'GOLDEN','mode':'llm'}).json()
            model.return_value={'status':'completed','output':[{'type':'message','content':[{'type':'output_text','text':'Saved record [MUSIC-golden]'}]}]}
            valid=TestClient(app).post('/api/collected-search',json={'question':'GOLDEN','mode':'llm'}).json()
        self.assertEqual(result['status'],'review_required')
        self.assertNotIn('Unsupported result',result['answer'])
        self.assertEqual(valid['status'],'found')
        self.assertTrue(valid['generated_by_llm'])
        self.assertTrue(valid['citation_ids_checked'])

    def test_provider_failures_are_distinct_and_never_expose_raw_messages(self):
        expected = {401:'ai_authentication_failed',403:'ai_permission_denied',404:'ai_model_unavailable',429:'ai_quota_or_rate_limit',500:'ai_connection_failed'}
        with patch.dict(os.environ,{'BTS_TRIO_ENABLE_AI':'1','OPENAI_API_KEY':'synthetic-key','OPENAI_MODEL':'synthetic'}),patch('server.knowledge_api.load_index',return_value=self.index):
            for code, detail in expected.items():
                with self.subTest(code=code),patch.object(lab,'call_openai',side_effect=RuntimeError('OpenAI HTTP '+str(code))):
                    response=TestClient(app).post('/api/collected-search',json={'question':'GOLDEN','mode':'llm'})
                    self.assertEqual(response.status_code,502)
                    self.assertEqual(response.json()['detail'],detail)
            with patch.object(lab,'call_openai',side_effect=RuntimeError('do not expose synthetic-key')):
                response=TestClient(app).post('/api/collected-search',json={'question':'GOLDEN','mode':'llm'})
                self.assertNotIn('synthetic-key',response.text)
                self.assertEqual(response.json()['detail'],'ai_connection_failed')
        self.assertTrue(__import__('server.ai_workbench',fromlist=['active_run']).active_run.acquire(blocking=False))
        __import__('server.ai_workbench',fromlist=['active_run']).active_run.release()

    def test_empty_sources_do_not_trigger_paid_generation(self):
        with patch.dict(os.environ,{'BTS_TRIO_ENABLE_AI':'1','OPENAI_API_KEY':'synthetic-key','OPENAI_MODEL':'synthetic'}),patch('server.knowledge_api.load_index',return_value=self.index),patch.object(lab,'call_openai',side_effect=AssertionError('not needed')):
            result=TestClient(app).post('/api/collected-search',json={'question':'zzzzmissing','mode':'llm'}).json()
        self.assertEqual(result['status'],'insufficient')


if __name__ == '__main__':
    unittest.main()
