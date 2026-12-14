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

SOURCE = 'TOUR'
DATASET = 'regional_visitors'
OUTPUT = ROOT / 'var' / 'impact_tour_candidates.json'
ENDPOINT = 'https://apis.data.go.kr/B551011/DataLabService/metcoRegnVisitrDDList'

def fetch_window(start, end):
    from decimal import Decimal
    key = os.environ['TOUR_API_KEY'].strip()
    if not key:
        raise ValueError('missing_key')
    a,b = [datetime.strptime(x,'%Y%m%d').date() for x in (start,end)]
    if not 0 <= (b-a).days <= 30:
        raise ValueError('invalid_date_range')
    rows = {}
    page = 1
    seen = 0
    while True:
        d = get_json(ENDPOINT, dict(serviceKey=key, MobileOS='ETC', MobileApp='BTSTRIO', startYmd=start, endYmd=end, numOfRows=100, pageNo=page, _type='json'))['response']
        if d['header']['resultCode'] != '0000':
            raise ValueError('api_error')
        body = d['body']
        total = int(body['totalCount'])
        items = body.get('items')
        if total == 0 and page == 1 and items in (None, '', [], {}):
            return {}
        if not isinstance(items, dict):
            raise ValueError('invalid_items')
        data = items.get('item')
        if total == 0 and page == 1 and data in (None, '', []):
            return {}
        if isinstance(data,dict):
            data=[data]
        if not isinstance(data,list) or not data or total<=0:
            raise ValueError('empty_page')
        for x in data:
            period, area, kind = [str(x[k]) for k in ('baseYmd','areaCode','touDivCd')]
            if not start <= period <= end or not area or not kind:
                raise ValueError('invalid_row')
            value = Decimal(str(x['touNum']))
            if not value.is_finite() or value<0:
                raise ValueError('invalid_count')
            rid='TOUR:metro:'+period+':'+area+':'+kind
            row=dict(id=rid, source='한국관광공사', category='경제·관광 파급효과', evidence_scope='background_statistics', human_review='pending', source_url='https://www.data.go.kr/data/15101972/openapi.do', period=period, area_code=area, area_name=x['areaNm'], visitor_type_code=kind, visitor_type=x['touDivNm'], value=str(value.normalize()), unit='명(추정)', aggregation='daily_estimated_visitors')
            if rid in rows and rows[rid]!=row:
                raise ValueError('conflicting_duplicate')
            rows[rid]=row
        seen+=len(data)
        if seen>=total:
            if seen!=total:
                raise ValueError('inconsistent_total')
            return rows
        page+=1
        if page>100:
            raise ValueError('page_limit')


def fetch():
    today = datetime.now(timezone(timedelta(hours=9))).date()
    start = os.environ.get('TOUR_START_YMD')
    end = os.environ.get('TOUR_END_YMD')
    if start or end:
        if not (start and end):
            raise ValueError('both_dates_required')
        return fetch_window(start, end)
    # Search successive seven-day windows, newest first, only on empty responses.
    # Transport, authentication and malformed-response errors are not suppressed.
    for lag in range(14, 85, 7):
        start = (today-timedelta(days=lag+6)).strftime('%Y%m%d')
        end = (today-timedelta(days=lag)).strftime('%Y%m%d')
        rows = fetch_window(start, end)
        if rows:
            return rows
    return {}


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
