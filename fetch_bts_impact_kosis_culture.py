"""Collect official cultural tourism background statistics. No DB writes or API key storage."""
import json
import os
import re
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit, parse_qsl

import requests

ROOT = Path(__file__).resolve().parent
OUTPUT = ROOT / 'var' / 'impact_kosis_culture_candidates.json'
ENDPOINT = 'https://kosis.kr/openapi/Param/statisticsParameterData.do'
TABLE = 'DT_113_STBL_1031838'
FIELDS = {'method', 'itmId', 'format', 'jsonVD', 'prdSe', 'newEstPrdCnt', 'outputFields', 'smblChk', 'orgId', 'tblId', 'prdInterval'} | {f'objL{i}' for i in range(1, 9)}


def parameters(url):
    u = urlsplit(url)
    if (u.scheme, u.netloc, u.path) != ('https', 'kosis.kr', '/openapi/Param/statisticsParameterData.do'):
        raise ValueError('invalid_request_url')
    p = {k: v for k, v in parse_qsl(u.query, keep_blank_values=True) if k in FIELDS}
    if p.get('orgId') != '113' or p.get('tblId') != TABLE or p.get('format') != 'json' or p.get('prdSe') not in ('Y', 'A') or not p.get('itmId') or not p.get('objL1') or not p.get('newEstPrdCnt'):
        raise ValueError('invalid_request_parameters')
    return p


def fetch(p):
    key = os.environ.get('KOSIS_API_KEY', '').strip()
    if not key:
        raise ValueError('missing_api_key')
    with requests.get(ENDPOINT, params={**p, 'apiKey': key}, timeout=(10, 40), allow_redirects=False) as r:
        if r.status_code != 200:
            raise RuntimeError('http_' + str(r.status_code))
        return r.json()


def normalize(data):
    if not isinstance(data, list) or not data:
        raise ValueError('empty_or_api_error')
    rows = {}
    for x in data:
        if x.get('ORG_ID') != '113' or x.get('TBL_ID') != TABLE or x.get('PRD_SE') != 'A':
            raise ValueError('unexpected_table')
        period, group, item = (x.get(k) for k in ('PRD_DE', 'C1', 'ITM_ID'))
        if not all(isinstance(v, str) and v for v in (period, group, item)) or not re.fullmatch(r'\d{4}', period) or 'DT' not in x:
            raise ValueError('invalid_row')
        rid = ':'.join(('KOSIS', TABLE, period, group, item))
        row = {k: x.get(k) for k in ('ORG_ID','TBL_ID','TBL_NM','PRD_SE','PRD_DE','C1','C1_NM','C1_OBJ_NM','ITM_ID','ITM_NM','UNIT_NM','DT','LST_CHN_DE')}
        row.update(id=rid, source='문화체육관광부 / KOSIS', category='문화·한국어 확산', evidence_scope='background_statistics', interpretation='한류 전체 관련 간접 지표; BTS 직접 영향력 또는 한국어 학습 통계 아님', human_review='pending', source_url='https://kosis.kr/statHtml/statHtml.do?orgId=113&tblId=' + TABLE)
        if rid in rows and rows[rid] != row:
            raise ValueError('conflicting_duplicate')
        rows[rid] = row
    return rows


def save(path, payload):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = None
    try:
        with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', dir=path.parent, delete=False) as f:
            tmp = Path(f.name)
            json.dump(payload, f, ensure_ascii=False, indent=2)
        os.replace(tmp, path)
    finally:
        if tmp and tmp.exists():
            tmp.unlink()


def collect(output=OUTPUT, fetcher=fetch):
    output = Path(output)
    old = json.loads(output.read_text(encoding='utf-8')) if output.exists() else {'history': [], 'candidates': []}
    known = {r['id']: r for r in old['candidates']}
    run = dict(source='KOSIS', dataset='culture_tourism', method='api', interval_hours_planned=24, checked_at=datetime.now(timezone.utc).isoformat(timespec='seconds'), status='error', count=None, new_count=0, changed_count=0)
    config = old.get('request_parameters', {})
    try:
        url = os.environ.get('KOSIS_CULTURE_REQUEST_URL', '')
        p = parameters(url) if url else parameters(ENDPOINT + '?' + requests.compat.urlencode({k:v for k,v in config.items() if k in FIELDS}))
        rows = normalize(fetcher(p))
        run.update(status='ok', count=len(rows), new_count=sum(k not in known for k in rows), changed_count=sum(k in known and known[k] != v for k,v in rows.items()), latest_period=max(v['PRD_DE'] for v in rows.values()))
        known.update(rows)
        config = p
    except Exception as e:
        run['error_type'] = type(e).__name__
        if isinstance(e, (RuntimeError, ValueError)) and re.fullmatch(r'http_\d+|invalid_request_url|invalid_request_parameters|missing_api_key|empty_or_api_error|unexpected_table|invalid_row|conflicting_duplicate', str(e)):
            run['error_code'] = str(e)
    run['total_count'] = len(known)
    save(output, {'latest':run, 'history':old['history']+[run], 'candidates':list(known.values()), 'request_parameters':{k:v for k,v in config.items() if k in FIELDS}})
    return run


if __name__ == '__main__':
    result = collect()
    print(json.dumps(result, ensure_ascii=False, indent=2))
    raise SystemExit(0 if result['status'] == 'ok' else 1)
