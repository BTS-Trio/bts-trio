"""Check shared preview authentication and isolated review gates; no production writes."""
import argparse
import base64
import inspect
import json
import os
import tempfile
from pathlib import Path
from unittest.mock import patch

from fastapi import HTTPException, Request, Response


def request(path='/', method='POST', host='203.0.113.10', headers=()):
    return Request({'type':'http','method':method,'scheme':'https','path':path,
                    'headers':[(b'host',b'preview.test'),*headers],'query_string':b'',
                    'client':(host,1234),'server':('preview.test',443)})


def check(output):
    results=[]
    def passed(name):results.append({'name':name,'result':'passed'})
    def blocked(name, action, code=403):
        try:action()
        except HTTPException as error:assert error.status_code==code,(name,error.status_code)
        else:raise AssertionError(name+' unexpectedly accepted')
        passed(name)
    with patch.dict(os.environ, {'BTS_TRIO_PREVIEW_PASSWORD':'synthetic-review-check-password',
          'BTS_TRIO_REQUIRE_PREVIEW_PASSWORD':'1','DATABASE_URL':'','SUPABASE_URL':'',
          'BTS_TRIO_ENABLE_AI':'','BTS_TRIO_ENABLE_HOSTED_AI':'','OPENAI_API_KEY':'',
          'BTS_TRIO_PUBLIC_READ':'0','BTS_TRIO_ENABLE_HOSTED_RESEARCH':'0',
          'BTS_TRIO_RESEARCH_BACKEND':'sqlite'}):
        from server import main, research_api as api
        from server.research_core import ResearchStore
        async def authentication():
            calls=[]
            async def next_handler(req):calls.append(req);return Response(status_code=204)
            r=await main.protect_preview(request('/api/health','GET'),next_handler)
            assert r.status_code==204;passed('health_does_not_require_preview_login')
            for label,headers in [('missing',()),('malformed',((b'authorization',b'Basic !!!'),)),
                ('wrong',((b'authorization',b'Basic '+base64.b64encode(b'team:wrong-synthetic-password')),))]:
                count=len(calls)
                r=await main.protect_preview(request('/api/articles','GET',headers=headers),next_handler)
                assert r.status_code==401 and len(calls)==count
                assert 'Basic' in r.headers['www-authenticate'] and r.headers['cache-control']=='no-store'
                passed(label+'_credentials_rejected_before_handler')
            auth=b'Basic '+base64.b64encode(b'team:synthetic-review-check-password')
            r=await main.protect_preview(request('/api/articles','GET',headers=((b'authorization',auth),)),next_handler)
            assert r.status_code==204 and calls[-1].state.preview_authenticated
            assert r.headers['cache-control']=='private, no-store'
            passed('valid_shared_login_marks_request_and_disables_shared_cache')
        # These middleware calls only await in-memory functions. Driving this
        # coroutine directly avoids creating a socketpair in restricted Windows.
        coroutine=authentication()
        try:
            coroutine.send(None)
        except StopIteration:
            pass
        else:
            coroutine.close()
            raise AssertionError('Middleware check unexpectedly requires asynchronous I/O')
        remote=request();remote.state.preview_authenticated=True
        payloads={api.Question:api.Question(question='synthetic'),
            api.Claim:api.Claim(record_id='G-02',field='title',expected='Butter'),
            api.DraftInput:api.DraftInput(evidence_ids=['G-02']),
            api.DraftEdit:api.DraftEdit(title='Synthetic correction',text='Synthetic fixture only',
                editor='synthetic_fixture',note='Access check only',expected_hash='0'*64),
            api.ReviewInput:api.ReviewInput(entity_type='record',entity_id='G-02',decision='approved',
                reviewer='synthetic_fixture',note='synthetic test, not real approval')}
        with patch.object(api,'ResearchStore',side_effect=AssertionError('Remote request accessed local storage')):
            for route in api.router.routes:
                if not route.path.startswith('/api/research/'):continue
                kwargs={}
                for name,param in inspect.signature(route.endpoint).parameters.items():
                    kwargs[name]=remote if name=='request' else payloads[param.annotation] if name=='payload' else 'synthetic-id'
                blocked('remote_shared_login_blocked_'+route.endpoint.__name__,lambda r=route,k=kwargs:r.endpoint(**k))
        spoofed=request(headers=((b'x-forwarded-for',b'127.0.0.1'),))
        blocked('forwarded_ip_does_not_grant_local_review_access',lambda:api.local_request(spoofed))
        cross=request(host='127.0.0.1',headers=((b'origin',b'https://other.test'),))
        blocked('local_cross_origin_review_rejected',lambda:api.local_request(cross))
        with tempfile.TemporaryDirectory() as directory:
            store=ResearchStore(Path(directory)/'synthetic-review.sqlite3');store.bootstrap()
            draft=store.make_draft(['G-02']);identifier=draft['id']
            def export_blocked(name):
                try:store.export_draft(identifier)
                except ValueError:passed(name)
                else:raise AssertionError(name+' unexpectedly exported')
            export_blocked('unapproved_draft_cannot_export')
            def review(kind,decision):
                return store.review(kind,'G-02' if kind=='record' else identifier,decision,
                    'synthetic_fixture','Synthetic fixture only; not a real human review',
                    'https://example.org/synthetic-source','synthetic source quotation')
            review('draft','approved');export_blocked('approved_draft_with_unapproved_source_cannot_export')
            review('record','approved');assert store.export_draft(identifier)['status']=='approved'
            passed('both_synthetic_approvals_allow_export')
            review('draft','rejected');export_blocked('rejected_draft_cannot_export')
            review('draft','correction_requested');export_blocked('correction_requested_cannot_export')
            review('draft','approved');assert store.export_draft(identifier)['status']=='approved'
            record=store.get('record','G-02');record={**record,'title':'Synthetic changed title'}
            store.import_records([record],{'type':'synthetic_test'})
            assert store.latest_review('record','G-02')['decision']=='stale_review'
            export_blocked('changed_source_invalidates_previous_export_approval')
            events=store.audit_log();reviews=[r for r in events if r['event']=='human_review_submitted']
            assert len(reviews)==5
            passed('all_five_review_events_retained_after_rejection_and_correction')
            passed('old_source_approval_marked_stale_after_source_change')
    report={'status':'passed','check_count':len(results),'checks':results,
       'scope':'direct middleware and handler calls, isolated SQLite; no HTTP transport or production writes',
       'approval_fixture':'synthetic test approvals only; not real article or source approval',
       'identity_model':'shared preview account; reviewer name in local review is self-reported',
       'individual_identity_or_role_separation_verified':False,
       'team_scope_decision':'pending','production_article_approval_changed':False}
    output=Path(output);output.parent.mkdir(parents=True,exist_ok=True)
    output.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps({k:report[k] for k in ('status','check_count','scope','identity_model')},ensure_ascii=True))
    return report


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',default='docs/daily/2026-12-09/review-security-check.json')
    check(parser.parse_args().output)
