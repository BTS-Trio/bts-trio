"""Regression checks for saved-evidence search and endpoint handlers."""
import unittest
import os
from unittest.mock import patch

from fastapi import HTTPException, Request
from pydantic import ValidationError
from server.evidence import local_records, retrieve
from server.main import SearchRequest, search, search_record
from server.search_catalog import catalog, search_catalog
from server.knowledge_api import CollectedQuestion, search as collected_search, configuration
from server.knowledge_api import answer_from_evidence


def local_request():
    return Request({'type': 'http', 'method': 'POST', 'scheme': 'http',
                    'path': '/', 'headers': [], 'query_string': b'',
                    'client': ('testclient', 1234), 'server': ('testserver', 80)})


class SearchExecutionTests(unittest.TestCase):
    def setUp(self):
        mocked = patch('server.evidence.load_evidence', return_value=local_records)
        mocked.start()
        self.addCleanup(mocked.stop)

    def test_titles_aliases_and_natural_questions(self):
        cases = {'Butter': ['G-02'], '버터': ['G-02'], 'Dynamite': ['G-01'],
                 'Butter 그래미 수상 기록은?': ['G-02'], 'G-02': ['G-02'],
                 'BTS의 주요 성과는?': ['G-01', 'G-02'], '베를린 팝업 일정': ['NOW-07'],
                 '가오슝 투어 일정': ['TOUR-01', 'TOUR-02', 'TOUR-03']}
        for query, ids in cases.items():
            with self.subTest(query=query):
                self.assertEqual([row.id for row in retrieve(query)], ids)

    def test_no_unrelated_answer_for_unsupported_or_unknown_query(self):
        for query in ['Butterfly', 'zzzzmissing', 'Butter 가사', 'Butter 빌보드 순위', '런던 팝업 일정']:
            with self.subTest(query=query):
                self.assertEqual(retrieve(query), [])

    def test_response_citations_resolve_to_the_same_source(self):
        result = search(SearchRequest(question='  Butter  '), local_request())
        self.assertIn('G-02', [row.id for row in result.evidence])
        for row in result.evidence:
            self.assertIn('[' + row.id + ']', result.answer)
            detail = search_record(row.id)
            self.assertEqual((detail['id'], detail['url']), (row.id, row.url))
            self.assertTrue(row.url.startswith('https://'))

    def test_empty_input_is_validation_error_and_no_matches_is_success(self):
        for query in ['', 'a' * 301]:
            with self.assertRaises(ValidationError):
                SearchRequest(question=query)
        with self.assertRaises(HTTPException) as error:
            search(SearchRequest(question='   '), local_request())
        self.assertEqual(error.exception.status_code, 422)
        result = search(SearchRequest(question='zzzzmissing'), local_request())
        self.assertEqual(result.evidence, [])
        self.assertIn('찾지 못했습니다', result.answer)

    def test_collected_server_search_uses_saved_index_without_generation(self):
        result = collected_search(CollectedQuestion(question='Butter'), local_request())
        self.assertFalse(result['generated_by_llm'])
        self.assertTrue(result['evidence'])
        self.assertNotIn('Butterfly', [row['title'] for row in result['evidence']])
        for row in result['evidence']:
            self.assertIn('[' + row['id'] + ']', result['answer'])

    def test_collected_no_results_and_ai_readiness(self):
        result = collected_search(CollectedQuestion(question='zzzzmissing'), local_request())
        self.assertEqual(result['status'], 'insufficient')
        self.assertEqual(result['evidence'], [])
        config = configuration(local_request())
        self.assertIn('available', config)
        self.assertNotIn('OPENAI_API_KEY', config)

    def test_one_catalog_contains_all_repository_sources_and_resolvable_ids(self):
        rows, warnings = catalog()
        self.assertFalse(warnings)
        self.assertEqual(len({row['id'] for row in rows}), len(rows))
        for dataset in ['등록 근거', '팀 정리 자료', '수집 자료']:
            self.assertTrue(any(row['dataset'] == dataset for row in rows))
        found, index, metadata = search_catalog('그래미')
        self.assertTrue({'G-01', 'G-02', 'BTS-N035'} <= {row['id'] for row in found})
        self.assertEqual(metadata['returned_count'], len(found))
        self.assertEqual(sum(index['source_counts'].values()), metadata['catalog_count'])

    def test_unified_korean_alias_and_title_boundaries(self):
        english = search_catalog('Butter')[0]
        korean = search_catalog('버터')[0]
        self.assertEqual([row['id'] for row in english], [row['id'] for row in korean])
        self.assertTrue({'G-02','BTS-REL-164','BTS-CHT-038'} <= {row['id'] for row in english})
        self.assertNotIn('Butterfly', [row['title'] for row in english])

    def test_unified_generation_receives_exact_search_records(self):
        with patch('server.main.answer_from_evidence', wraps=answer_from_evidence) as answer:
            result = search(SearchRequest(question='그래미'), local_request())
        passed_rows = answer.call_args.args[3]
        self.assertEqual([row['id'] for row in passed_rows], [row.id for row in result.evidence])
        self.assertFalse(result.generated_by_llm)

    def test_unified_ai_uses_team_evidence_and_rejects_unknown_citations(self):
        from experiments.heum_agent import lab
        with patch.dict(os.environ, {'BTS_TRIO_ENABLE_AI':'1', 'OPENAI_API_KEY':'synthetic-test-key', 'OPENAI_MODEL':'synthetic'}):
            for citation, expected in [('BTS-N035', 'found'), ('FAKE-UNKNOWN', 'review_required')]:
                response = {'status':'completed','output':[{'type':'message','content':[{
                    'type':'output_text','text':'Synthetic summary [' + citation + ']'}]}]}
                with patch.object(lab, 'call_openai', return_value=response) as provider:
                    result = search(SearchRequest(question='그래미',mode='llm'), local_request())
                self.assertEqual(result.status, expected)
                self.assertTrue(result.generated_by_llm)
                self.assertIn('BTS-N035', provider.call_args.args[0]['input'][0]['content'])
                if expected == 'review_required':
                    self.assertNotIn('FAKE-UNKNOWN', result.answer)


if __name__ == '__main__':
    unittest.main()
