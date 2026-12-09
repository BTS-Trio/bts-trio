"""Check the implemented DB/API interface using saved data and temporary SQLite."""
import argparse
import json
import os
import re
import tempfile
from pathlib import Path
from unittest.mock import patch

from fastapi import HTTPException, Request
from pydantic import ValidationError


def check(output):
    output=Path(output);output.mkdir(parents=True,exist_ok=True)
    results=[]
    def passed(name):results.append({'name':name,'result':'passed'})
    def rejected(name, action, error_type, code=None):
        try:action()
        except error_type as error:
            if code is not None:assert error.status_code==code
        else:raise AssertionError(name+' unexpectedly accepted')
        passed(name)
    with patch.dict(os.environ,{'DATABASE_URL':'','SUPABASE_URL':'','BTS_TRIO_ENABLE_AI':'','OPENAI_API_KEY':''}):
        from server import main, database, research_api as api
        from server.search_catalog import catalog, SearchRecord
        from server.team_research import radar_candidates
        root=Path(__file__).resolve().parents[1]
        sql=(root/'db/postgresql/001_bts_trio_schema.sql').read_text(encoding='utf-8')
        table_names=re.findall(r'CREATE TABLE bts_trio\.(\w+)\s*\(',sql)
        assert len(table_names)==10 and set(table_names)==set(database.TABLES)
        passed('SQL_and_database_adapter_use_same_ten_tables')
        assert 'REFERENCES bts_trio.record_versions(record_id, revision)' in sql
        passed('source_versions_referenced_by_composite_key')
        schema=main.app.openapi()
        required={'/api/search':'post','/api/search/evidence/{evidence_id}':'get',
            '/api/radar':'get','/api/articles':'get','/api/db/status':'get',
            '/api/research/verify':'post','/api/research/drafts':'post',
            '/api/research/reviews':'post','/api/research/drafts/{draft_id}/export':'get'}
        for path,method in required.items():
            assert method in schema['paths'][path];passed(method.upper()+' '+path+' declared')
        payload=main.SearchRequest(question='G-02');assert payload.mode=='extract'
        passed('search_defaults_to_saved_evidence_extraction')
        for name,data in [('missing_question',{}),('empty_question',{'question':''}),
                          ('question_over_300',{'question':'x'*301}),
                          ('unknown_mode',{'question':'G-02','mode':'unregistered'})]:
            rejected(name,lambda d=data:main.SearchRequest.model_validate(d),ValidationError)
        assert main.SearchRequest(question='x'*300,mode='llm').mode=='llm'
        passed('question_300_and_explicit_llm_mode_schema_valid')
        request=Request({'type':'http','method':'POST','scheme':'http','path':'/',
            'headers':[],'query_string':b'','client':('testclient',1234),'server':('testserver',80)})
        rejected('whitespace_question_rejected_by_handler',
                 lambda:main.search(main.SearchRequest(question=' '),request),HTTPException,422)
        with patch('server.search_catalog.read_catalog',return_value=(None,'not_configured')):
            rows,warnings=catalog();index={row['id']:row for row in rows}
            assert len(index)==len(rows);passed('catalog_ids_are_unique')
            for row in rows:SearchRecord.model_validate(row)
            passed('all_saved_catalog_records_match_public_response_model')
            for identifier in ('G-02','BTS-CHT-038'):
                assert identifier in index;passed(identifier+'_evidence_id_resolves')
            chart=index['BTS-CHT-038'];assert chart['peak_position']==1
            assert chart.get('current_week_rank') is None
            passed('peak_one_preserved_and_missing_weekly_rank_not_filled_with_zero')
            response=main.search(payload,request).model_dump(mode='json')
            assert response['mode']=='extract' and response['generated_by_llm'] is False
            assert response['human_review']=='pending'
            assert any(row['id']=='G-02' for row in response['evidence'])
            assert all(row['id'] in index for row in response['evidence'])
            passed('search_returns_same_catalog_ids_without_AI_or_automatic_approval')
            with patch.object(main,'catalog',return_value=(rows,warnings)):
                rejected('unknown_evidence_returns_404',lambda:main.search_record('SYNTHETIC-MISSING-ID'),HTTPException,404)
            detail=SearchRecord.model_validate(chart).model_dump(mode='json')
        radar=radar_candidates()
        assert isinstance(radar['records'],list) and radar['human_review_required'] is True
        assert {'data_source_counts','database_state','warnings'}<=radar.keys()
        assert set(radar['data_source_counts'])=={'database','json'}
        passed('radar_uses_record_list_and_explicit_source_counts')
        assert all({'previous','current'}<=row.keys() for row in radar['records'])
        passed('radar_comparison_values_are_inside_each_record')
        articles=main.approved_articles()
        assert isinstance(articles['articles'],list) and len(articles['articles'])>=2
        assert all(row['status']=='approved' and row['approval'].get('approved_on')
                   and set(row['approval']) == {'approved_on'} for row in articles['articles'])
        passed('published_articles_have_explicit_approval_and_preserve_multiple_items')
        with tempfile.TemporaryDirectory() as directory,patch.dict(os.environ,{'BTS_TRIO_RESEARCH_DB':str(Path(directory)/'contract.sqlite3')}):
            api.sync(request)
            draft=api.draft(api.DraftInput(evidence_ids=['G-02']),request)
            assert {'id','text','evidence_ids','evidence_hashes','generator','status'}<=draft.keys()
            assert 'draft' not in draft and draft['status']=='pending'
            passed('local_draft_returns_flat_object_with_explicit_generator_and_review')
            rejected('unapproved_draft_export_returns_422',lambda:api.export(draft['id'],request),HTTPException,422)
            remote=Request({'type':'http','method':'POST','scheme':'https','path':'/',
                'headers':[],'query_string':b'','client':('203.0.113.10',1234),'server':('preview.test',443)})
            rejected('remote_research_search_returns_403',lambda:api.search(api.Question(question='G-02'),remote),HTTPException,403)
        samples={'search_request':payload.model_dump(),'search_response':response,
            'saved_chart_response':detail,'radar_response':{k:radar[k] for k in ('database_state','data_source_counts','human_review_required','warnings')},
            'radar_record_example':radar['records'][0] if radar['records'] else None,
            'local_draft_response':draft,'database_schema_tables':table_names}
        (output/'api-contract-examples.json').write_text(json.dumps(samples,ensure_ascii=False,indent=2),encoding='utf-8')
        (output/'api-openapi.json').write_text(json.dumps(schema,ensure_ascii=False,indent=2),encoding='utf-8')
    report={'status':'passed','checked_on_kst':'2026-12-09','check_count':len(results),'checks':results,
        'path_count':len(schema['paths']),'catalog_record_count':len(rows),
        'scope':'OpenAPI, SQL text, direct handlers, saved data and temporary SQLite; no production DB writes or paid AI',
        'live_HTTP_transport_checked':False,'live_database_checked':False,'team_contract_agreed':False,
        'notes':['PostgreSQL tables checked by SQL text, not a live migration or permissions audit',
                 'Examples use saved JSON fallback; they are not current production DB snapshots']}
    (output/'api-contract-check.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps({k:report[k] for k in ('status','check_count','path_count','catalog_record_count','scope')},ensure_ascii=True))
    return report


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',default='docs/daily/2026-12-09')
    check(parser.parse_args().output)
