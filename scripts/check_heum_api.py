"""Call API handlers against isolated SQLite; does not verify an HTTP server."""
import json
import os
import tempfile
from pathlib import Path
from unittest.mock import patch
from fastapi import HTTPException, Request
from server import main, research_api as api
from server.team_research import radar_candidates


def check(output):
    request = Request({'type':'http','method':'POST','scheme':'http','path':'/',
        'headers':[],'query_string':b'','client':('127.0.0.1',1234),'server':('127.0.0.1',80)})
    results=[]
    def success(name, action):
        result=action();results.append({'name':name,'result':'passed'});return result
    def rejected(name, action, code):
        try:action()
        except HTTPException as error:assert error.status_code==code
        else:raise AssertionError(name+' unexpectedly accepted')
        results.append({'name':name,'result':'passed','expected_error':code})
    with tempfile.TemporaryDirectory() as directory, patch.dict(os.environ, {
        'BTS_TRIO_RESEARCH_DB':str(Path(directory)/'api.sqlite3'),'DATABASE_URL':'',
        'BTS_TRIO_ENABLE_AI':'','OPENAI_API_KEY':'','OPENAI_MODEL':''}):
        assert success('health',main.health)['status']=='ok'
        success('evidence_detail',lambda:main.search_record('G-02'))
        assert success('radar_file_fallback',radar_candidates)['human_review_required']
        success('saved_snapshot_sync',lambda:api.sync(request))
        found=success('evidence_id_search',lambda:api.search(api.Question(question='G-02'),request))
        assert any(row['id']=='G-02' for row in found['records'])
        value=success('structured_claim_comparison',lambda:api.verify(
            api.Claim(record_id='G-02',field='title',expected='Butter'),request))
        assert value['verdict']=='match' and value['human_review']=='pending'
        draft=success('draft_generation',lambda:api.draft(api.DraftInput(evidence_ids=['G-02']),request))
        packet=success('draft_review_packet',lambda:api.draft_review(draft['id'],request))
        assert not packet['ready_to_export']
        rejected('unapproved_export_blocked',lambda:api.export(draft['id'],request),422)
        rejected('missing_source_quote_blocks_approval',lambda:api.review(api.ReviewInput(
            entity_type='record',entity_id='G-02',decision='approved',reviewer='synthetic_test',
            note='synthetic fixture; no real human approval',source_url='https://example.org'),request),422)
        other=Request({'type':'http','method':'POST','scheme':'http','path':'/',
            'headers':[(b'origin',b'https://other.test')],'query_string':b'',
            'client':('127.0.0.1',1234),'server':('127.0.0.1',80)})
        rejected('cross_origin_rejected',lambda:api.search(api.Question(question='Butter'),other),403)
        success('audit_read',lambda:api.audit(request))
    report={'status':'passed','checks':results,'check_count':len(results),
        'scope':'direct handler calls and isolated SQLite; no HTTP transport, deployment or production authorization audit'}
    Path(output).write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps(report,ensure_ascii=True))


if __name__=='__main__':check('docs/daily/2026-12-09/api-delivery-check.json')
