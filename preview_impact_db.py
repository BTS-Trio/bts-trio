"""Offline validation of impact snapshot. Never connects to DB or writes files."""
import json
import hashlib
from collections import Counter
from datetime import datetime
from pathlib import Path
from urllib.parse import urlsplit, parse_qsl

SETS = {'un_geneva','un_news','unicef','hybe_rss','lovemyself','kosis_tourism','kosis_culture','ksif','tour'}
STATS = {'kosis_tourism','kosis_culture','ksif','tour'}

def require(ok, code):
    if not ok:
        raise ValueError(code)

def safe_url(url):
    if not isinstance(url,str): return False
    p=urlsplit(url)
    return (p.scheme=='https' and bool(p.hostname) and not p.username and not p.password
            and not any(k.lower() in ('apikey','servicekey','token','password','key') for k,v in parse_qsl(p.query,keep_blank_values=True)))

def inspect(d):
    ds=d['datasets']; rows=d['records']; seen=set(); counts=Counter(); types=Counter(); jobs=set()
    require(len(ds)==len(SETS) and {x['dataset'] for x in ds}==SETS,'dataset_set')
    sources={x['dataset']:x['source'] for x in ds}
    for r in rows:
        name=r['dataset']; p=r['payload']; rid=r['record_id']; kind=r['record_type']
        require(name in SETS and r['source']==sources[name],'source_mapping')
        require(isinstance(rid,str) and bool(rid.strip()) and p.get('id')==rid,'record_id')
        key='IMPACT-V1-'+hashlib.sha256((name+'\x00'+rid).encode()).hexdigest()
        require(key not in seen,'duplicate_id'); seen.add(key)
        require(kind==('statistic' if name in STATS else 'article_candidate'),'record_type')
        require(safe_url(p.get('source_url') or p.get('url')),'source_url')
        if kind=='statistic':
            require(p.get('evidence_scope')=='background_statistics','statistic_scope')
            require(bool(p.get('PRD_DE') or p.get('period')),'period')
            require('DT' in p or 'value' in p,'value_field')
            require(bool(p.get('UNIT_NM') or p.get('unit')),'unit')
        else:
            require(isinstance(p.get('title'),str) and bool(p['title'].strip()),'article_title')
        counts[name]+=1; types[kind]+=1
    for x in ds:
        name=x['dataset']; require(x['stored_count']==counts[name],'stored_count')
        require(isinstance(x['history'],list) and bool(x['history']),'history')
        for run in x['history']:
            t=datetime.fromisoformat(run['checked_at'].replace('Z','+00:00'))
            require(t.tzinfo is not None,'timestamp')
            require(run['status'] in ('ok','error','partial','no_data','empty'),'run_status')
            jobs.add((name,t.isoformat()))
    return counts,types,len(jobs)

def main():
    try:
        d=json.loads((Path(__file__).resolve().parent/'var/impact_integrated_snapshot.json').read_text(encoding='utf-8-sig'))
        counts,types,jobs=inspect(d)
        print('PREVIEW OK')
        for x in d['datasets']: print(x['dataset'],counts[x['dataset']])
        print('STATISTICS:',types['statistic']); print('ARTICLE CANDIDATES:',types['article_candidate']); print('DATASET RUNS:',jobs); print('DB WRITES: 0')
        return 0
    except ValueError as e:
        print('PREVIEW FAILED:',str(e) if str(e) in {'dataset_set','source_mapping','record_id','duplicate_id','record_type','source_url','statistic_scope','period','value_field','unit','article_title','stored_count','history','timestamp','run_status'} else type(e).__name__)
        return 1
    except Exception as e:
        print('PREVIEW FAILED:',type(e).__name__); return 1
if __name__=='__main__': raise SystemExit(main())
