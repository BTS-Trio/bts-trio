"""Impact staging sync. Offline by default; --check read-only; --apply writes."""
import argparse, hashlib, json, os
from pathlib import Path
from urllib.parse import urlsplit, parse_qsl
from preview_impact_db import inspect

ROOT=Path(__file__).resolve().parent
TABLES=('impact_staging','impact_collection_runs','impact_staging_versions')
SECRET_FIELDS={'apikey','servicekey','password','token','databaseurl','authorization','accesskey','secretkey'}

def guard(obj):
    if isinstance(obj,dict):
        for k,v in obj.items():
            if ''.join(c for c in k.lower() if c.isalnum()) in SECRET_FIELDS:
                raise ValueError('secret_field')
            guard(v)
    elif isinstance(obj,list):
        for v in obj: guard(v)
    elif isinstance(obj,str) and obj.startswith(('http://','https://')):
        u=urlsplit(obj)
        if u.username or u.password or any(''.join(c for c in k.lower() if c.isalnum()) in SECRET_FIELDS|{'key'} for k,v in parse_qsl(u.query,keep_blank_values=True)):
            raise ValueError('secret_url')

def prepare(d):
    counts,types,n=inspect(d)
    guard(d)
    rows=[]; runs={}
    for r in d['records']:
        body=r['payload']
        # A source candidate is never a human-approved publication.
        body={**body,'human_review':'pending'}
        rows.append((r['dataset'],r['record_id'],r['source'],r['record_type'],body))
    for ds in d['datasets']:
        for h in ds['history']:
            key=(ds['dataset'],h['checked_at'])
            value={**h,'source':ds['source'],'method':ds['method'],'interval_hours_planned':ds['interval_hours_planned']}
            if key in runs and runs[key]!=value: raise ValueError('conflicting_run')
            runs[key]=value
    for ds in d.get('policy_diagnostics',[]):
        for h in ds['history']:
            runs[(ds['dataset'],h['checked_at'])]={**h,'policy_diagnostic':True}
    return rows,runs

def main():
    p=argparse.ArgumentParser(); m=p.add_mutually_exclusive_group(); m.add_argument('--check',action='store_true'); m.add_argument('--apply',action='store_true'); p.add_argument('--proxy-port',type=int); a=p.parse_args()
    try:
        d=json.loads((ROOT/'var/impact_integrated_snapshot.json').read_text(encoding='utf-8-sig'))
        rows,runs=prepare(d)
        print('STAGING INPUT OK',len(rows),'RECORDS',len(runs),'RUNS INCLUDING POLICY DIAGNOSTICS')
        if not (a.check or a.apply): print('DB WRITES: 0'); return 0
        from server import database
        from psycopg.types.json import Jsonb
        if a.proxy_port:
            from psycopg.conninfo import conninfo_to_dict,make_conninfo
            opts=conninfo_to_dict(database.database_url()); opts.update(host='127.0.0.1',port=str(a.proxy_port),sslmode='disable'); opts.pop('hostaddr',None); os.environ['DATABASE_URL']=make_conninfo(**opts)
        with database.connect(timeout=10) as conn:
            with conn.transaction():
                if not a.apply: conn.execute('SET TRANSACTION READ ONLY')
                conn.execute("SET LOCAL statement_timeout='60s'")
                conn.execute("SET LOCAL lock_timeout='5s'")
                for table in TABLES:
                    exists=conn.execute('SELECT to_regclass(%s)',('bts_trio.'+table,)).fetchone()[0]
                    print(table,'READY' if exists else 'MISSING')
                    if not exists: continue
                    print('SELECT PERMISSION:',conn.execute('SELECT has_table_privilege(%s, %s)',('bts_trio.'+table,'SELECT')).fetchone()[0])
                if not a.apply: print('DB CONNECTION OK; DB WRITES: 0'); return 0
                if not conn.execute("SELECT pg_try_advisory_xact_lock(hashtext('bts_trio_impact_staging'))").fetchone()[0]: raise ValueError('sync_busy')
                for dataset,rid,source,kind,body in rows:
                    digest=hashlib.sha256(json.dumps(body,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()
                    conn.execute('INSERT INTO bts_trio.impact_staging_versions(dataset,record_id,content_hash,payload) VALUES (%s,%s,%s,%s) ON CONFLICT DO NOTHING',(dataset,rid,digest,Jsonb(body)))
                    conn.execute('INSERT INTO bts_trio.impact_staging(dataset,record_id,source,record_type,payload) VALUES (%s,%s,%s,%s,%s) ON CONFLICT(dataset,record_id) DO UPDATE SET source=EXCLUDED.source,record_type=EXCLUDED.record_type,payload=EXCLUDED.payload,updated_at=now() WHERE (impact_staging.source,impact_staging.record_type,impact_staging.payload) IS DISTINCT FROM (EXCLUDED.source,EXCLUDED.record_type,EXCLUDED.payload)',(dataset,rid,source,kind,Jsonb(body)))
                for (ds,t),body in runs.items():
                    conn.execute('INSERT INTO bts_trio.impact_collection_runs(dataset,checked_at,payload) VALUES (%s,%s,%s) ON CONFLICT DO NOTHING',(ds,t,Jsonb(body)))
                actual={(x[0],x[1]):tuple(x[2:]) for x in conn.execute('SELECT dataset,record_id,source,record_type,payload FROM bts_trio.impact_staging')}
                if any(actual.get((ds,rid))!=(source,kind,body) for ds,rid,source,kind,body in rows): raise ValueError('readback_failed')
                for (ds,t),body in runs.items():
                    got=conn.execute('SELECT payload FROM bts_trio.impact_collection_runs WHERE dataset=%s AND checked_at=%s',(ds,t)).fetchone()
                    if not got or got[0]!=body: raise ValueError('run_readback_failed')
        print('STAGING COMMIT OK; READBACK VERIFIED'); return 0
    except Exception as e:
        print('STAGING FAILED:',type(e).__name__); return 1
if __name__=='__main__': raise SystemExit(main())
