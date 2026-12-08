"""Sync collected public metadata; preview unless --apply is explicitly supplied."""
import argparse
import json
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from scripts.import_json_to_db import collect, UPSERT
from server import database


def source_states():
    states = {}
    for kind, filename in [('news', 'bts_news.json'), ('video', 'bts_videos.json'), ('music', 'bts_music.json')]:
        payload = json.loads((ROOT / 'public/data' / filename).read_text(encoding='utf-8-sig'))
        state = payload.get('status')
        if state not in ('ok', 'partial'):
            raise ValueError('collection_not_ready')
        states[kind] = state
    return states


def synchronize(conn, rows, apply=False):
    """One atomic save; compare all public fields and verify before commit."""
    from psycopg.types.json import Jsonb

    ids = [row[0] for row in rows]
    expected = {row[0]: tuple(row[1:]) for row in rows}
    if not ids or len(ids) != len(expected):
        raise ValueError('empty_or_duplicate_records')
    select = 'SELECT id,title,kind,source_name,source_url,body FROM bts_trio.records WHERE id = ANY(%s)'
    with conn.transaction():
        conn.execute("SET LOCAL statement_timeout = '30s'")
        conn.execute("SET LOCAL lock_timeout = '5s'")
        if apply and not conn.execute("SELECT pg_try_advisory_xact_lock(hashtext('bts_trio_collected_sync'))").fetchone()[0]:
            raise ValueError('another_sync_running')
        before = {row[0]: tuple(row[1:]) for row in conn.execute(select, (ids,))}
        inserted = sum(rid not in before for rid in expected)
        changed = sum(rid in before and before[rid] != body for rid, body in expected.items())
        if apply:
            for rid, title, kind, source, url, body in rows:
                if before.get(rid) != expected[rid]:
                    conn.execute(UPSERT, (rid, title, kind, source, url, Jsonb(body)))
            after = {row[0]: tuple(row[1:]) for row in conn.execute(select, (ids,))}
            if any(after.get(rid) != body for rid, body in expected.items()):
                raise ValueError('readback_mismatch')
        return {'status': 'saved' if apply else 'preview', 'source_count': len(rows),
                'new_count': inserted, 'changed_count': changed,
                'unchanged_count': len(rows) - inserted - changed,
                'readback_verified': apply, 'human_review': 'pending'}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--proxy-port', type=int, help='Local Cloud SQL Auth Proxy port; never a remote host')
    parser.add_argument('--report', type=Path, default=ROOT / 'var/db-sync-result.json')
    args = parser.parse_args(argv)
    report = {'status': 'failed', 'readback_verified': False,
              'checked_at': datetime.now(timezone.utc).isoformat()}
    exit_code = 1
    try:
        states = source_states()
        rows, skipped = collect(['news', 'video', 'music', 'chart', 'award'])
        if skipped:
            raise ValueError('invalid_public_metadata')
        if not database.is_configured():
            raise ValueError('database_not_configured')
        if args.proxy_port is not None:
            if not 1024 <= args.proxy_port <= 65535:
                raise ValueError('invalid_proxy_port')
            from psycopg.conninfo import conninfo_to_dict, make_conninfo
            options = conninfo_to_dict(database.database_url())
            # TLS/authentication to GCP is supplied by the local Cloud SQL proxy.
            options.update(host='127.0.0.1', port=str(args.proxy_port), sslmode='disable')
            options.pop('hostaddr', None)
            os.environ['DATABASE_URL'] = make_conninfo(**options)
        from psycopg import OperationalError
        for attempt in range(1, 4):
            try:
                with database.connect(timeout=5) as conn:
                    result = synchronize(conn, rows, apply=args.apply)
                report.update(result, attempts=attempt, collection_status=states)
                exit_code = 0
                break
            except OperationalError:
                if attempt == 3:
                    raise
                time.sleep(attempt * 2)
    except Exception as error:
        # Do not stringify DB errors: they can contain a host/user/password.
        report.update(error_type=type(error).__name__, reason=database.classify(error))
        if isinstance(error, ValueError):
            report['reason'] = 'input_or_readback_validation_failed'
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(report, ensure_ascii=False))
    return exit_code


if __name__ == '__main__':
    raise SystemExit(main())
