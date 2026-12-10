"""Read-only recovery of impact collector files from PostgreSQL.
Default output is a new isolated directory; existing files are never replaced.
"""
import argparse
import json
import os
from pathlib import Path
from datetime import datetime
from collections import defaultdict

ROOT = Path(__file__).resolve().parent


def timestamp(value):
    d = value if isinstance(value, datetime) else datetime.fromisoformat(value.replace('Z', '+00:00'))
    if d.tzinfo is None:
        raise ValueError('naive_timestamp')
    return d


def recover(records, runs):
    from build_impact_snapshot import SPECS
    from sync_impact_staging import guard
    specs = {ds: (source, name, hours) for source, ds, name, hours in SPECS}
    specs.update({'un_geneva': ('UN Geneva', 'impact_candidates.json', 1),
                  'un_news': ('UN News', 'impact_candidates.json', 1)})
    candidates = defaultdict(list)
    histories = defaultdict(list)
    seen = set()
    for ds, rid, source, kind, body in records:
        if ds not in specs or source != specs[ds][0] or not isinstance(body, dict) or body.get('id') != rid:
            raise ValueError('invalid_record')
        expected_kind = 'statistic' if source in ('KOSIS', 'KSIF', 'TOUR') else 'article_candidate'
        if kind != expected_kind or (ds, rid) in seen:
            raise ValueError('invalid_record_kind_or_duplicate')
        seen.add((ds, rid))
        candidates[ds].append(body)
    for ds, checked_at, body in runs:
        if ds not in specs and ds != 'hybe_direct':
            raise ValueError('unknown_dataset')
        if not isinstance(body, dict) or timestamp(body['checked_at']) != timestamp(checked_at):
            raise ValueError('invalid_run_timestamp')
        if ds == 'hybe_direct':
            if body.get('policy_diagnostic') is not True:
                raise ValueError('invalid_policy_diagnostic')
        elif body.get('source') != specs[ds][0] or body.get('interval_hours_planned') != specs[ds][2]:
            raise ValueError('invalid_run_metadata')
        histories[ds].append(body)
    for ds in (*specs, 'hybe_direct'):
        if not histories[ds]:
            raise ValueError('missing_history')
        histories[ds].sort(key=lambda h: timestamp(h['checked_at']))
    result = {}
    for ds, (source, name, hours) in specs.items():
        if ds.startswith('un_'):
            continue
        hist = histories[ds]
        result[name] = dict(latest=hist[-1], history=hist, candidates=candidates[ds])
    un_hist = []
    left = {timestamp(h['checked_at']): h for h in histories['un_geneva']}
    right = {timestamp(h['checked_at']): h for h in histories['un_news']}
    if left.keys() != right.keys():
        raise ValueError('un_history_pair_mismatch')
    for t in sorted(left):
        a, b = left[t], right[t]
        states = {h['source']: {k: v for k, v in h.items() if k not in ('source', 'method', 'interval_hours_planned', 'checked_at')} for h in (a, b)}
        ok = sum(s.get('status') == 'ok' for s in states.values())
        un_hist.append(dict(checked_at=a['checked_at'], status='ok' if ok == 2 else 'partial' if ok else 'error', sources=states,
                            source='UN', method='rss', interval_hours_planned=1))
    un_rows = candidates['un_geneva'] + candidates['un_news']
    if any(r.get('source') != specs[ds][0] for ds in ('un_geneva', 'un_news') for r in candidates[ds]):
        raise ValueError('invalid_un_payload_source')
    # Original UN aggregate historical counts were not stored in DB.
    # Only the current total is recoverable; do not invent historical counts.
    un_hist[-1]['total_count'] = len(un_rows)
    result['impact_candidates.json'] = dict(latest=un_hist[-1], history=un_hist, candidates=un_rows)
    hist = [{k: v for k, v in h.items() if k != 'policy_diagnostic'} for h in histories['hybe_direct']]
    result['impact_hybe_candidates.json'] = dict(latest=hist[-1], history=hist, candidates=[])
    guard(result)
    return result


def verify(folder, records, runs):
    from build_impact_snapshot import build
    from sync_impact_staging import prepare
    rows2, runs2 = prepare(build(folder))
    expected = {(ds, rid): (source, kind, body) for ds, rid, source, kind, body in records}
    actual = {(ds, rid): (source, kind, body) for ds, rid, source, kind, body in rows2}
    expected_runs = {(ds, timestamp(t)): body for ds, t, body in runs}
    actual_runs = {(ds, timestamp(t)): body for (ds, t), body in runs2.items()}
    if expected != actual or expected_runs != actual_runs:
        raise ValueError('roundtrip_mismatch')
    print('ROUNDTRIP VERIFIED:', len(actual), 'RECORDS', len(actual_runs), 'RUNS')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path, default=ROOT/'var'/'impact_restore_check')
    parser.add_argument('--proxy-port', type=int)
    args = parser.parse_args()
    try:
        from server import database
        if args.proxy_port:
            from psycopg.conninfo import conninfo_to_dict, make_conninfo
            opts = conninfo_to_dict(database.database_url())
            opts.update(host='127.0.0.1', port=str(args.proxy_port), sslmode='disable')
            opts.pop('hostaddr', None)
            os.environ['DATABASE_URL'] = make_conninfo(**opts)
        with database.connect(timeout=10) as conn:
            with conn.transaction():
                conn.execute('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
                conn.execute("SET LOCAL statement_timeout='60s'")
                records = list(conn.execute('SELECT dataset,record_id,source,record_type,payload FROM bts_trio.impact_staging ORDER BY dataset,record_id'))
                runs = list(conn.execute('SELECT dataset,checked_at,payload FROM bts_trio.impact_collection_runs ORDER BY dataset,checked_at'))
        if not records or not runs:
            raise ValueError('empty_database')
        result = recover(records, runs)
        folder = args.output.resolve()
        folder.mkdir(parents=True, exist_ok=True)
        if any((folder/name).exists() for name in result):
            raise FileExistsError('existing_snapshot')
        for name, data in result.items():
            with (folder/name).open('x', encoding='utf-8') as out:
                json.dump(data, out, ensure_ascii=False, indent=2)
        verify(folder, records, runs)
        print('RESTORE OK:', len(result), 'FILES; DB WRITES: 0')
        return 0
    except Exception as exc:
        print('RESTORE FAILED:', type(exc).__name__)
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
