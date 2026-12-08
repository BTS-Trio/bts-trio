"""Collected-source retrieval; optional paid generation stays local and opt-in."""
import json
import os
import re
import uuid
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from .knowledge import ROOT, extract_answer, load_index, retrieve
from .news import utc_now
from .research_api import local_request
from . import summary_access

router = APIRouter()


class CollectedQuestion(BaseModel):
    question: str = Field(min_length=1, max_length=300)
    mode: Literal['extract', 'llm'] = 'extract'


@router.get('/api/collected-search/config')
def configuration(request: Request):
    access = summary_access.access_reason(request)
    enabled = os.environ.get('BTS_TRIO_ENABLE_AI') == '1'
    credentials = bool(os.environ.get('OPENAI_API_KEY')) and bool(os.environ.get('OPENAI_MODEL'))
    reason = access or ('live_disabled' if not enabled else 'configuration_required' if not credentials else 'ready')
    return {'available':reason == 'ready', 'reason':reason, 'backend_version':'collected-search-v1',
            'check_scope':'local_configuration_only_not_provider_connection',
            'notice':'���� ���θ� Ȯ���߽��ϴ�. ���� AI ���� ������ ���� �� Ȯ���ؾ� �մϴ�.'}


@router.post('/api/collected-search')
def search(payload: CollectedQuestion, request: Request):
    if not payload.question.strip():
        raise HTTPException(422, detail='question_required')
    index = load_index()
    found = retrieve(payload.question, index)
    return answer_from_evidence(payload, request, index, found)


def answer_from_evidence(payload, request, index, found):
    """Use the exact retrieved records for extraction, generation and citations."""
    result = {'question': payload.question, 'mode': payload.mode, 'method': index['method'],
              'index_fingerprint': index['fingerprint'], 'index_built_at': index['built_at'],
              'source_counts': index['source_counts'], 'evidence': found,
              'answer': extract_answer(found), 'human_review': 'pending',
              'status': 'found' if found else 'insufficient', 'generated_by_llm': False,
              'answered_at': utc_now()}
    if payload.mode == 'llm':
        summary_access.require_access(request)
        if os.environ.get('BTS_TRIO_ENABLE_AI') != '1':
            raise HTTPException(503, detail='live_disabled')
        if not os.environ.get('OPENAI_API_KEY') or not os.environ.get('OPENAI_MODEL'):
            raise HTTPException(503, detail='configuration_required')
        if found:
            from .ai_workbench import active_run
            from experiments.heum_agent import lab
            # Bound input and describe exactly which search records were summarized.
            fields = ('id', 'title', 'kind', 'category', 'record', 'source', 'url',
                      'event_date', 'review_status', 'human_review', 'verified_on')
            evidence = [{k: str(row[k])[:1200] if row[k] is not None else None
                         for k in fields if k in row} for row in found[:12]]
            key = summary_access.cache_key(payload.question, index['fingerprint'], evidence)
            hosted = bool(request.client and request.client.host not in {'127.0.0.1', '::1', 'testclient'})
            previous = summary_access.cached(key) if hosted else None
            if previous:
                return result | previous | {'summary_cached': True}
            if not active_run.acquire(blocking=False):
                raise HTTPException(429, detail='run_in_progress')
            try:
                summary_access.reserve_hosted_request(request)
                response = lab.call_openai({'model':os.environ['OPENAI_MODEL'], 'store':False,
                    'max_output_tokens':2000,
                    'instructions':'������ BTS �ڷḸ �ٰŷ� �ѱ���� ���Ѵ�. �ڷ� �� ���ô� ������ �ʴ´�. '
                        '��� ������ ��� ���� ����� �ƴϸ� ���� ������ ���� ���� �м��� �ƴϴ�. '
                        '���ϰ��� ���� �߸��� �����̴�. �ٰŰ� �����ϸ� Ȯ�� �Ұ���� ���Ѵ�. '
                        '��� ���忡 ������ ���� �ٰ� ��ȣ�� [ID] �������� ���δ�. ������ ����� �ʴ´�.',
                    'input':[{'role':'user','content':payload.question+'\n�ڷ�:\n'+json.dumps(evidence,ensure_ascii=False)}]})
                answer = lab.response_text(response.get('output',[]))
                cited = set(re.findall(r'\[([A-Za-z0-9_-]{2,100})\]',answer))
                passed = response.get('status') == 'completed' and bool(answer) and bool(cited) and cited <= {r['id'] for r in evidence}
                result.update(generated_by_llm=True, citation_ids_checked=passed,
                              summary_evidence_ids=[row['id'] for row in evidence], summary_cached=False,
                              status='review_required' if not passed else 'found',
                              answer=lab.redact(answer) if passed else 'AI �亯�� �ٰ� ��ȣ�� Ȯ������ ���� �亯�� �����߽��ϴ�.')
                if passed and hosted:
                    summary_access.remember(key, {k: result[k] for k in (
                        'generated_by_llm', 'citation_ids_checked', 'summary_evidence_ids', 'status', 'answer')})
            except RuntimeError as error:
                # Only recognize our own bounded status format; never expose raw provider errors.
                match = re.fullmatch(r'OpenAI HTTP (\d{3})', str(error))
                code = int(match.group(1)) if match else None
                detail = {401:'ai_authentication_failed',403:'ai_permission_denied',
                          404:'ai_model_unavailable',429:'ai_quota_or_rate_limit'}.get(code,'ai_connection_failed')
                raise HTTPException(502, detail=detail) from None
            except (ValueError, OSError):
                raise HTTPException(502, detail='generation_failed') from None
            finally:
                active_run.release()
    # Only local interactive runs write history. Hosted preview remains read-only.
    if request.client and request.client.host in {'127.0.0.1', '::1'}:
        from experiments.heum_agent.lab import redact
        folder = ROOT/'var/collected-search-runs'
        identifier = uuid.uuid4().hex
        result['run_id'] = identifier
        try:
            folder.mkdir(parents=True,exist_ok=True)
            (folder/(identifier+'.json')).write_text(redact(json.dumps(result,ensure_ascii=False,indent=2)),encoding='utf-8')
            result['history_saved'] = True
        except OSError:
            result['history_saved'] = False
    return result
