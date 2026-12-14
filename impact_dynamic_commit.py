"""Dynamic impact staging commit. No writes unless called with apply=True."""
from commit_impact_preview_fixed import live, digest

def delta(before, after):
    old, old_runs=before
    new, new_runs=after
    if not old.keys() <= new.keys() or any(new_runs.get(k)!=v for k,v in old_runs.items()):
        raise ValueError('baseline_loss')
    changed={k:v for k,v in new.items() if old.get(k)!=v}
    for k,(source,kind,body) in changed.items():
        if body.get('human_review')!='pending' or kind not in ('statistic','article_candidate'):
            raise ValueError('review_or_kind')
        if k in old and (old[k][:2]!=(source,kind) or old[k][2].get('human_review')!='pending' or old[k][2].get('review_status','pending')!='pending' or body.get('review_status','pending')!='pending'):
            raise ValueError('protected_record')
    return changed,{k:v for k,v in new_runs.items() if k not in old_runs}

def commit(before,after,apply=False):
    from server import database
    from psycopg.types.json import Jsonb
    changed,runs=delta(before,after)
    with database.connect(timeout=10) as conn:
        with conn.transaction():
            conn.execute('SET TRANSACTION ISOLATION LEVEL SERIALIZABLE' + ('' if apply else ' READ ONLY'))
            conn.execute("SET LOCAL statement_timeout='60s'")
            conn.execute("SET LOCAL lock_timeout='5s'")
            if conn.execute('SELECT current_database()').fetchone()[0]!='bts_trio': raise ValueError('wrong_database')
            if apply and not conn.execute("SELECT pg_try_advisory_xact_lock(hashtext('bts_trio_impact_staging'))").fetchone()[0]: raise ValueError('sync_busy')
            current=live(conn)
            if current!=before: raise ValueError('database_changed_since_preview')
            if not apply:
                print('DYNAMIC DELTA CHECK OK; DB WRITES: 0'); return
            for (ds,rid),(source,kind,body) in changed.items():
                for version in ([before[0][(ds,rid)][2],body] if (ds,rid) in before[0] else [body]):
                    h=digest(version)
                    conn.execute('INSERT INTO bts_trio.impact_staging_versions(dataset,record_id,content_hash,payload) VALUES (%s,%s,%s,%s) ON CONFLICT DO NOTHING',(ds,rid,h,Jsonb(version)))
                    got=conn.execute('SELECT payload FROM bts_trio.impact_staging_versions WHERE dataset=%s AND record_id=%s AND content_hash=%s',(ds,rid,h)).fetchone()
                    if not got or got[0]!=version: raise ValueError('version_mismatch')
                if (ds,rid) in before[0]:
                    old=before[0][(ds,rid)][2]
                    result=conn.execute('UPDATE bts_trio.impact_staging SET payload=%s,updated_at=now() WHERE dataset=%s AND record_id=%s AND payload=%s',(Jsonb(body),ds,rid,Jsonb(old)))
                    if result.rowcount!=1: raise ValueError('concurrent_change')
                else:
                    conn.execute('INSERT INTO bts_trio.impact_staging(dataset,record_id,source,record_type,payload) VALUES (%s,%s,%s,%s,%s)',(ds,rid,source,kind,Jsonb(body)))
            for (ds,t),body in runs.items():
                conn.execute('INSERT INTO bts_trio.impact_collection_runs(dataset,checked_at,payload) VALUES (%s,%s,%s)',(ds,t,Jsonb(body)))
            if live(conn)!=after: raise ValueError('readback_mismatch')
    print('DYNAMIC COMMIT OK; READBACK VERIFIED')
