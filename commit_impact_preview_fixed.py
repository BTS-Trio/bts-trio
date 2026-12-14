"""Safely append a verified impact collection preview; default is read-only.
Existing rows, review decisions and history are never updated or deleted.
"""
import argparse
import hashlib
import json
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def timestamp(value):
    t = value if isinstance(value, datetime) else datetime.fromisoformat(value.replace('Z', '+00:00'))
    if t.tzinfo is None:
        raise ValueError('naive_timestamp')
    return t


def snapshot(path):
    from sync_impact_staging import prepare
    d = json.loads(path.read_text(encoding='utf-8-sig'))
    if any(r['payload'].get('human_review', 'pending') != 'pending' for r in d['records']):
        raise ValueError('reviewed_record_requires_manual_handling')
    rows, runs = prepare(d)
    records = {(ds, rid): (source, kind, body) for ds, rid, source, kind, body in rows}
    history = {(ds, timestamp(t)): body for (ds, t), body in runs.items()}
    if len(records) != len(rows) or len(history) != len(runs):
        raise ValueError('duplicate_key')
    return records, history


def find_snapshot(counts):
    matches = []
    for p in (ROOT/'var').glob('impact_auto_*/impact_integrated_snapshot.json'):
        try:
            rows, runs = snapshot(p)
        except (ValueError, KeyError, OSError, TypeError):
            continue
        if (len(rows), len(runs)) == counts:
            matches.append(p)
    if len(matches) != 1:
        raise ValueError('snapshot_not_unique')
    return matches[0]


def additions(before, after):
    if any(k not in after or after[k] != v for k, v in before.items()):
        raise ValueError('existing_content_changed_or_missing')
    return {k: v for k, v in after.items() if k not in before}


def live(conn):
    records = {(ds, rid): (source, kind, body) for ds, rid, source, kind, body in conn.execute(
        'SELECT dataset,record_id,source,record_type,payload FROM bts_trio.impact_staging')}
    runs = {(ds, timestamp(t)): body for ds, t, body in conn.execute(
        'SELECT dataset,checked_at,payload FROM bts_trio.impact_collection_runs')}
    return records, runs


def digest(body):
    return hashlib.sha256(json.dumps(body, sort_keys=True, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest()


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--before', type=Path)
    p.add_argument('--after', type=Path)
    p.add_argument('--apply', action='store_true')
    a = p.parse_args()
    try:
        before = snapshot(a.before or find_snapshot((5256, 26)))
        after = snapshot(a.after or find_snapshot((5262, 31)))
        new = additions(before[0], after[0])
        runs = additions(before[1], after[1])
        if not (a.before and a.after) and (len(new), len(runs)) != (6, 5):
            raise ValueError('unexpected_delta')
        if any(kind != 'article_candidate' or body.get('human_review') != 'pending' for _, kind, body in new.values()):
            raise ValueError('unexpected_new_record_type')
        print('DELTA VERIFIED:', len(new), 'NEW RECORDS', len(runs), 'NEW RUNS; EXISTING CHANGES: 0', flush=True)
        from server import database
        from psycopg.types.json import Jsonb
        with database.connect(timeout=10) as conn:
            with conn.transaction():
                if not a.apply:
                    conn.execute('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
                conn.execute("SET LOCAL statement_timeout='60s'")
                conn.execute("SET LOCAL lock_timeout='5s'")
                if conn.execute('SELECT current_database()').fetchone()[0] != 'bts_trio':
                    raise ValueError('wrong_database')
                if a.apply and not conn.execute("SELECT pg_try_advisory_xact_lock(hashtext('bts_trio_impact_staging'))").fetchone()[0]:
                    raise ValueError('sync_busy')
                current = live(conn)
                if current != before and current != after:
                    raise ValueError('database_changed_since_preview')
                if current == after:
                    print('ALREADY SAVED; VERIFYING VERSIONS', flush=True)
                else:
                    print('DB BASELINE MATCH:', len(current[0]), 'RECORDS', len(current[1]), 'RUNS', flush=True)
                    if not a.apply:
                        print('CHECK OK; DB WRITES: 0')
                        return 0
                    for (ds, rid), (source, kind, body) in new.items():
                        conn.execute('INSERT INTO bts_trio.impact_staging_versions(dataset,record_id,content_hash,payload) VALUES (%s,%s,%s,%s) ON CONFLICT DO NOTHING', (ds,rid,digest(body),Jsonb(body)))
                        conn.execute('INSERT INTO bts_trio.impact_staging(dataset,record_id,source,record_type,payload) VALUES (%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING', (ds,rid,source,kind,Jsonb(body)))
                    for (ds,t), body in runs.items():
                        conn.execute('INSERT INTO bts_trio.impact_collection_runs(dataset,checked_at,payload) VALUES (%s,%s,%s) ON CONFLICT DO NOTHING', (ds,t,Jsonb(body)))
                if live(conn) != after:
                    raise ValueError('readback_mismatch')
                for (ds,rid), (_,_,body) in new.items():
                    got = conn.execute('SELECT payload FROM bts_trio.impact_staging_versions WHERE dataset=%s AND record_id=%s AND content_hash=%s', (ds,rid,digest(body))).fetchone()
                    if got is None or got[0] != body:
                        raise ValueError('version_readback_mismatch')
        print('APPEND COMMIT OK; READBACK VERIFIED' if a.apply else 'CHECK OK; DB WRITES: 0')
        print('TOTAL:', len(after[0]), 'RECORDS', len(after[1]), 'RUNS')
        return 0
    except Exception as exc:
        # Do not print connection strings, payloads or exception details from external systems.
        safe = {'reviewed_record_requires_manual_handling','duplicate_key','snapshot_not_unique','existing_content_changed_or_missing','unexpected_delta','unexpected_new_record_type','wrong_database','sync_busy','database_changed_since_preview','readback_mismatch','version_readback_mismatch','naive_timestamp'}
        print('APPEND STOPPED:', str(exc) if isinstance(exc, ValueError) and str(exc) in safe else type(exc).__name__)
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
