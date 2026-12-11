"""Isolated impact collection preview. No shared database writes.
Default: restore and plan. --collect: collect and validate dynamic delta; no DB writes.
"""
import argparse
import importlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from datetime import datetime, timezone, timedelta

ROOT = Path(__file__).resolve().parent
JOBS = (
    ('server.impact', 'impact_candidates.json', 1),
    ('fetch_bts_impact_unicef', 'impact_unicef_candidates.json', 6),
    ('fetch_bts_impact_hybe_rss', 'impact_hybe_rss_candidates.json', 6),
    ('fetch_bts_impact_lovemyself', 'impact_lovemyself_candidates.json', 6),
    ('fetch_bts_impact_kosis', 'impact_kosis_candidates.json', 24),
    ('fetch_bts_impact_kosis_culture', 'impact_kosis_culture_candidates.json', 24),
    ('fetch_bts_impact_ksif', 'impact_ksif_candidates.json', 24),
    ('fetch_bts_impact_tour', 'impact_tour_candidates.json', 24),
)


def due(data, hours, now):
    stamp = datetime.fromisoformat(data['latest']['checked_at'].replace('Z', '+00:00'))
    if stamp.tzinfo is None or stamp > now + timedelta(minutes=5):
        raise ValueError('invalid_latest_time')
    return now - stamp >= timedelta(hours=hours)


def index(rows):
    result = {r['id']: r for r in rows}
    if len(result) != len(rows):
        raise ValueError('duplicate_candidate')
    return result


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def normalized(row):
    return {**row, 'human_review': 'pending'}


def verify_delta(old, new):
    a, b = index(old['candidates']), index(new['candidates'])
    if not a.keys() <= b.keys():
        raise ValueError('candidate_loss')
    if new['history'][:-1] != old['history'] or new['history'][-1] != new['latest']:
        raise ValueError('history_loss_or_rewrite')
    if new['latest']['status'] not in ('ok', 'partial', 'error', 'no_data', 'empty'):
        raise ValueError('invalid_status')
    changed = sum(normalized(a[k]) != normalized(b[k]) for k in a)
    if new['latest']['status'] == 'error' and (changed or b.keys() != a.keys()):
        raise ValueError('failed_collection_changed_data')
    if any(a[k].get('human_review', 'pending') != 'pending' for k in a):
        raise ValueError('reviewed_record_requires_manual_handling')
    return len(b.keys() - a.keys()), changed


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--collect', action='store_true')
    p.add_argument('--apply', action='store_true', help='Save a successful collection after baseline verification')
    p.add_argument('--proxy-port', type=int)
    a = p.parse_args()
    if a.apply and (not a.collect or os.environ.get('BTS_IMPACT_WRITE_ENABLED') != '1'):
        p.error('--apply requires --collect and BTS_IMPACT_WRITE_ENABLED=1')
    try:
        from build_impact_snapshot import build
        from sync_impact_staging import prepare
        if a.collect:
            for key in ('TOUR_START_YMD', 'TOUR_END_YMD'):
                if os.environ.get(key):
                    raise ValueError('tour_override_present')
        parent = ROOT / 'var'
        parent.mkdir(exist_ok=True)
        folder = Path(tempfile.mkdtemp(prefix='impact_auto_', dir=parent))
        cmd = [sys.executable, str(ROOT/'restore_impact_snapshot.py'), '--output', str(folder)]
        if a.proxy_port:
            cmd += ['--proxy-port', str(a.proxy_port)]
        subprocess.run(cmd, cwd=ROOT, check=True)
        baseline = build(folder)
        before, old_runs = prepare(baseline)
        baseline_path = folder / "baseline.json"
        baseline_path.write_text(json.dumps(baseline, ensure_ascii=False), encoding="utf-8")
        now = datetime.now(timezone.utc)
        failed = 0
        executed = 0
        for module, name, hours in JOBS:
            path = folder/name
            old = read(path)
            ready = due(old, hours, now)
            print('DUE' if ready else 'SKIP', module, flush=True)
            if not ready or not a.collect:
                continue
            # Each collector accepts an explicit output path. Never use its default.
            if any(r.get('human_review', 'pending') != 'pending' for r in old['candidates']):
                raise ValueError('reviewed_record_requires_manual_handling')
            importlib.import_module(module).collect(output=path)
            new = read(path)
            added, changed = verify_delta(old, new)
            # Restored rows contain a staging-only pending field; normalize comparison.
            # Do not rewrite historical run payloads.
            if module != 'server.impact':
                new['latest']['new_count'] = added
                if 'changed_count' in new['latest']:
                    new['latest']['changed_count'] = changed
                new['history'][-1] = new['latest']
                path.write_text(json.dumps(new, ensure_ascii=False, indent=2), encoding='utf-8')
            status = new['latest']['status']
            failed += status != 'ok'
            executed += 1
            print('RESULT', module, status, 'NEW', added, 'CHANGED', changed, flush=True)
        snapshot = build(folder)
        after, runs = prepare(snapshot)
        old_ids = {(x[0], x[1]) for x in before}
        if not old_ids <= {(x[0], x[1]) for x in after}:
            raise ValueError('record_loss')
        if any(runs.get(k) != v for k, v in old_runs.items()):
            raise ValueError('run_loss_or_rewrite')
        with (folder/'impact_integrated_snapshot.json').open('x', encoding='utf-8') as f:
            json.dump(snapshot, f, ensure_ascii=False, indent=2)
        from commit_impact_preview_fixed import snapshot as read_snapshot
        from impact_dynamic_commit import delta, commit
        before_state=read_snapshot(baseline_path)
        after_state=read_snapshot(folder/'impact_integrated_snapshot.json')
        changes,new_runs=delta(before_state,after_state)
        print('DYNAMIC DELTA:', len(changes), 'NEW OR CHANGED RECORDS',len(new_runs),'NEW RUNS')
        if a.proxy_port:
            from server import database
            from psycopg.conninfo import conninfo_to_dict,make_conninfo
            opts=conninfo_to_dict(database.database_url()); opts.update(host='127.0.0.1',port=str(a.proxy_port),sslmode='disable'); opts.pop('hostaddr',None)
            os.environ['DATABASE_URL']=make_conninfo(**opts)
        commit(before_state,after_state,apply=False)
        if a.apply:
            if failed:
                raise ValueError('collection_failed_no_commit')
            if changes or new_runs:
                commit(before_state,after_state,apply=True)
                print('SAVE VERIFIED:',len(after),'RECORDS',len(runs),'RUNS')
            else:
                print('NO DELTA; DB WRITES: 0')
        print('PREVIEW OK:', len(after), 'RECORDS', len(runs), 'RUNS')
        print('EXECUTED:', executed, 'FAILED:', failed, 'MODE:', 'apply' if a.apply else 'preview')
        print('OUTPUT:', folder)
        return 1 if failed else 0
    except ModuleNotFoundError as exc:
        print('AUTO PREVIEW FAILED: ModuleNotFoundError', 'MODULE:', exc.name if exc.name and all(part.isidentifier() for part in exc.name.split('.')) else 'unknown')
        return 1
    except Exception as exc:
        print('AUTO PREVIEW FAILED:', type(exc).__name__)
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
