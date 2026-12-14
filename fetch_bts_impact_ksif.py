import json
import os
import tempfile
from datetime import datetime, timezone, timedelta
from pathlib import Path
import requests

ROOT = Path(__file__).resolve().parent

def get_json(url, params):
    with requests.get(url, params=params, timeout=(10, 45), allow_redirects=False) as r:
        if r.status_code != 200:
            raise ValueError('http_' + str(r.status_code))
        return r.json()

def save(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = None
    try:
        with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', dir=path.parent, delete=False) as f:
            tmp = Path(f.name)
            json.dump(data, f, ensure_ascii=False, indent=2, allow_nan=False)
        os.replace(tmp, path)
    finally:
        if tmp and tmp.exists():
            tmp.unlink()

SOURCE = 'KSIF'
DATASET = 'korean_language'
OUTPUT = ROOT / 'var' / 'impact_ksif_candidates.json'
ENDPOINT = 'https://api.odcloud.kr/api/15127358/v1/uddi:abbddb92-4a53-4c6c-a6ed-e2252bbce050'

def fetch():
    key = os.environ['KSIF_API_KEY'].strip()
    if not key:
        raise ValueError('missing_key')
    rows = {}
    page = 1
    seen = 0
    while True:
        d = get_json(ENDPOINT, dict(page=page, perPage=100, serviceKey=key))
        data = d['data']
        total = int(d['totalCount'])
        if not isinstance(data, list) or not data or total <= 0:
            raise ValueError('empty_page')
        for x in data:
            country = str(x['국가명']).strip()
            if not country:
                raise ValueError('missing_country')
            years = [k for k in x if len(k)==5 and k[:4].isdigit() and k.endswith('년')]
            if not years:
                raise ValueError('missing_years')
            for y in years:
                v = x[y]
                if v is not None and (not isinstance(v, (int,float)) or isinstance(v,bool) or v < 0):
                    raise ValueError('invalid_count')
                rid = 'KSIF:' + country + ':' + y[:4]
                row = dict(id=rid, source='세종학당재단', category='문화·한국어 확산', evidence_scope='background_statistics', human_review='pending', source_url='https://www.data.go.kr/data/15127358/fileData.do', country=country, period=y[:4], value=v, unit='명')
                if rid in rows and rows[rid]!=row:
                    raise ValueError('conflicting_duplicate')
                rows[rid]=row
        seen += len(data)
        if seen >= total:
            if seen != total:
                raise ValueError('inconsistent_total')
            return rows
        page += 1
        if page > 100:
            raise ValueError('page_limit')


def collect(output=None, fetcher=None):
    output = Path(output or OUTPUT)
    old = json.loads(output.read_text(encoding='utf-8')) if output.exists() else {'history': [], 'candidates': []}
    known = {r['id']: r for r in old['candidates']}
    run = dict(source=SOURCE, dataset=DATASET, method='api', interval_hours_planned=24, checked_at=datetime.now(timezone.utc).isoformat(timespec='seconds'), status='error', count=None, new_count=0, changed_count=0)
    try:
        rows = (fetcher or fetch)()
        if not rows:
            raise ValueError('empty_data')
        run.update(status='ok', count=len(rows), new_count=sum(k not in known for k in rows), changed_count=sum(k in known and known[k] != v for k,v in rows.items()), latest_period=max(v['period'] for v in rows.values()))
        known.update(rows)
    except Exception as e:
        run['error_type'] = type(e).__name__
        # Never print exception text or request URL containing a credential.
        run['error_code'] = 'collection_failed'
    run['total_count'] = len(known)
    save(output, {'latest':run, 'history':old['history']+[run], 'candidates':list(known.values())})
    return run

if __name__ == '__main__':
    result = collect()
    print(json.dumps(result, ensure_ascii=False, indent=2))
    raise SystemExit(0 if result['status'] == 'ok' else 1)
