import json
import os
import subprocess
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from fastapi import HTTPException, Request
from . import summary_access
from .published_articles import articles


def remote(origin='https://example.test', authenticated=True):
    request = Request({'type': 'http', 'method': 'POST', 'scheme': 'https',
                       'path': '/api/search', 'headers': [(b'host', b'example.test'), (b'origin', origin.encode())],
                       'client': ('203.0.113.10', 1234), 'server': ('example.test', 443)})
    request.state.preview_authenticated = authenticated
    return request


class HostedSummaryTests(unittest.TestCase):
    def setUp(self):
        summary_access._requests.clear()
        summary_access._cache.clear()

    def test_explicit_opt_in_authentication_and_same_origin_are_all_required(self):
        with patch.dict(os.environ, {'BTS_TRIO_ENABLE_HOSTED_AI': ''}):
            self.assertEqual(summary_access.access_reason(remote()), 'local_only')
        with patch.dict(os.environ, {'BTS_TRIO_ENABLE_HOSTED_AI': '1'}):
            self.assertEqual(summary_access.access_reason(remote(authenticated=False)), 'authentication_required')
            for origin in ('https://other.test', 'http://example.test', ''):
                self.assertEqual(summary_access.access_reason(remote(origin)), 'same_origin_required')
            self.assertIsNone(summary_access.access_reason(remote()))

    def test_hosted_requests_are_limited_before_another_paid_request(self):
        for _ in range(6):
            summary_access.reserve_hosted_request(remote())
        with self.assertRaises(HTTPException) as error:
            summary_access.reserve_hosted_request(remote())
        self.assertEqual(error.exception.status_code, 429)

    def test_only_explicitly_approved_articles_are_served(self):
        payload = {'articles': [
            {'id': 'draft', 'status': 'draft'},
            {'id': 'missing-approval', 'status': 'approved'},
            {'id': 'approved', 'status': 'approved', 'approval': {
                'basis': 'explicit_user_chat', 'approved_by': 'test', 'approved_on': '2026-12-08'},
             'paragraphs': [{'text': 'test'}], 'sources': [{'id': 'test'}]}]}
        with patch('server.published_articles.PATH') as file:
            file.read_text.return_value = json.dumps(payload)
            rows = articles()
            self.assertEqual([row['id'] for row in rows], ['approved'])
            self.assertEqual(rows[0]['approval'], {'approved_on': '2026-12-08'})

    def test_docker_layout_reads_backend_packaged_articles_without_public_data(self):
        source = Path(__file__).with_name('bts_approved_articles.json')
        expected = articles()
        with TemporaryDirectory() as directory:
            packaged = Path(directory) / 'server/bts_approved_articles.json'
            packaged.parent.mkdir(parents=True)
            packaged.write_bytes(source.read_bytes())
            with patch('server.published_articles.PATH', packaged):
                rows = articles()
            self.assertTrue(expected)
            self.assertEqual(rows, expected)

    def test_packaged_articles_keep_approval_details_out_of_public_data(self):
        public_path = Path(__file__).resolve().parents[1] / 'public/data/bts_approved_articles.json'
        self.assertFalse(public_path.exists())
        rows = articles()
        self.assertEqual({row['id'] for row in rows}, {'HEUM-ARTICLE-20261209-01', 'GRAMMY-20261208'})
        self.assertEqual({row['id']: len(row['paragraphs']) for row in rows},
                         {'HEUM-ARTICLE-20261209-01': 4, 'GRAMMY-20261208': 3})
        self.assertTrue(all(set(row['approval']) == {'approved_on'} for row in rows))

    def test_actual_preview_middleware_controls_remote_summary_and_cache(self):
        script = r'''
import json
from unittest.mock import patch
from fastapi.testclient import TestClient
from server.main import app
from server import summary_access
from experiments.heum_agent import lab
client=TestClient(app,base_url='https://example.test',client=('203.0.113.10',1234))
rows=[{'id':f'R-{i}','title':'test','kind':'reference','category':'64th Grammy / Best Pop Duo/Group Performance','event_date':'2022-04-03','human_review':'pending','record':'saved source','source':'test','url':'https://example.org','private_note':'never-send-this'} for i in range(13)]
index={'method':'test','fingerprint':'stable','built_at':'test','source_counts':{'test':13}}
metadata={'catalog_count':13,'returned_count':13}
reply={'status':'completed','output':[{'type':'message','content':[{'type':'output_text','text':'summary [R-0]'}]}]}
with patch('server.main.search_catalog',return_value=(rows,index,metadata)),patch.object(lab,'call_openai',return_value=reply) as provider:
    payload={'question':'test','mode':'llm'}
    assert client.post('/api/search',json=payload).status_code==401
    assert client.post('/api/search',json=payload,auth=('team','wrong')).status_code==401
    auth=('team','synthetic-preview-password')
    assert client.post('/api/search',json=payload,auth=auth,headers={'Origin':'https://evil.test'}).status_code==403
    assert client.post('/api/search',json=payload,auth=auth).status_code==403
    first=client.post('/api/search',json=payload,auth=auth,headers={'Origin':'https://example.test'})
    assert first.status_code==200,first.text
    assert first.json()['generated_by_llm'] and len(first.json()['summary_evidence_ids'])==12
    sent=json.loads(provider.call_args.args[0]['input'][0]['content'].splitlines()[2])
    assert len(sent)==12 and sent[0]['category']==rows[0]['category']
    assert sent[0]['event_date']=='2022-04-03' and sent[0]['human_review']=='pending'
    assert 'private_note' not in sent[0] and 'never-send-this' not in json.dumps(sent)
    again=client.post('/api/search',json=payload,auth=auth,headers={'Origin':'https://example.test'})
    assert again.json()['summary_cached'] and provider.call_count==1
    assert client.get('/api/collected-search/config',auth=auth).json()['available']
    assert 'synthetic-private-key' not in first.text
'''
        environment = dict(os.environ, BTS_TRIO_PREVIEW_PASSWORD='synthetic-preview-password',
                           BTS_TRIO_ENABLE_HOSTED_AI='1', BTS_TRIO_ENABLE_AI='1',
                           OPENAI_API_KEY='synthetic-private-key', OPENAI_MODEL='synthetic-model',
                           DATABASE_URL='', SUPABASE_URL='', SUPABASE_SECRET_KEY='')
        result = subprocess.run([sys.executable, '-c', script], env=environment,
                                capture_output=True, text=True, timeout=25)
        self.assertEqual(result.returncode, 0, result.stderr)


if __name__ == '__main__':
    unittest.main()
