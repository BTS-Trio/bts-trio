"""Read-only impact staging views; no raw payloads or approval promotion."""
import base64
import json
from urllib.parse import urlsplit, parse_qsl
from fastapi import APIRouter, HTTPException
from . import database

router = APIRouter(prefix='/api/impact')
DATASETS = ('un_geneva','un_news','unicef','hybe_rss','lovemyself','kosis_tourism','kosis_culture','ksif','tour','hybe_direct')

def safe_url(value):
    try:
        u = urlsplit(value)
        if u.scheme != 'https' or not u.hostname or u.username or u.password or u.fragment:
            return ''
        if any(k.lower() not in ('orgid','tblid','id','v','lang') for k,v in parse_qsl(u.query, keep_blank_values=True)):
            return ''
        return value
    except (ValueError, TypeError, AttributeError):
        return ''

def evidence_id(ds, rid):
    return 'IMPACT-STAGE-' + base64.urlsafe_b64encode(json.dumps([ds,rid], separators=(',',':')).encode()).decode().rstrip('=')

def decode_id(value):
    if not value.startswith('IMPACT-STAGE-') or len(value)>500:
        raise ValueError('invalid_id')
    token=value[13:]
    pair=json.loads(base64.urlsafe_b64decode(token+'='*(-len(token)%4)))
    if not isinstance(pair,list) or len(pair)!=2 or pair[0] not in DATASETS or not isinstance(pair[1],str) or evidence_id(*pair)!=value:
        raise ValueError('invalid_id')
    return pair

def article(ds,rid,source,body):
    url=safe_url(body.get('source_url') or body.get('url'))
    title=body.get('title')
    if not url or not isinstance(title,str) or not title.strip():
        return None
    return dict(id=evidence_id(ds,rid),title=title[:500],kind='impact_candidate',category='글로벌 영향력 기사 후보',source=source,dataset=ds,url=url,record='자동 수집한 제목 정보입니다. 원문 대조 및 사람 검토가 필요합니다.',verified_on=None,event_date=None,human_review='pending',review_status='pending')

@router.get('/status')
def status():
    if not database.is_configured():
        return {'state':'not_configured','datasets':[],'articles':[]}
    try:
        with database.connect(timeout=5) as conn:
            with conn.transaction():
                conn.execute('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
                conn.execute("SET LOCAL statement_timeout='10s'")
                counts={d:n for d,n in conn.execute('SELECT dataset,count(*) FROM bts_trio.impact_staging GROUP BY dataset')}
                runs={d:(t,b) for d,t,b in conn.execute('SELECT DISTINCT ON (dataset) dataset,checked_at,payload FROM bts_trio.impact_collection_runs ORDER BY dataset,checked_at DESC')}
                rows=list(conn.execute("SELECT dataset,record_id,source,payload FROM bts_trio.impact_staging WHERE record_type='article_candidate' ORDER BY updated_at DESC,dataset,record_id LIMIT 50"))
        data=[]
        for ds in DATASETS:
            t,b=runs.get(ds,(None,{}))
            s=b.get('status')
            data.append(dict(dataset=ds,count=counts.get(ds,0),checked_at=t.isoformat() if t else None,status=s if s in ('ok','error','partial','empty','no_data','blocked') else 'unknown',policy_diagnostic=ds=='hybe_direct'))
        return {'state':'connected','datasets':data,'articles':[a for row in rows if (a:=article(*row))]}
    except Exception:
        raise HTTPException(503,detail='impact_unavailable') from None

@router.get('/evidence/{identifier}')
def evidence(identifier:str):
    try: ds,rid=decode_id(identifier)
    except (ValueError,TypeError,UnicodeError): raise HTTPException(404,detail='impact_not_found') from None
    if not database.is_configured(): raise HTTPException(503,detail='impact_unavailable')
    try:
        with database.connect(timeout=5) as conn:
            with conn.transaction():
                conn.execute('SET TRANSACTION READ ONLY')
                conn.execute("SET LOCAL statement_timeout='10s'")
                row=conn.execute("SELECT dataset,record_id,source,payload FROM bts_trio.impact_staging WHERE dataset=%s AND record_id=%s AND record_type='article_candidate'",(ds,rid)).fetchone()
        result=article(*row) if row else None
    except Exception: raise HTTPException(503,detail='impact_unavailable') from None
    if result is None: raise HTTPException(404,detail='impact_not_found')
    return result
