"""Persist candidates derived from saved weekly observations, never collect a live chart.

Called within the metadata sync transaction. Existing manually managed candidates
and human decisions are preserved. A changed managed candidate needs new review.
"""
from scripts.build_tae_chart_evidence import build_snapshot

DETECTOR = 'saved_weekly_chart_comparison_v1'
SELECT = '''SELECT id,title,reason,status,body FROM bts_trio.candidates
WHERE id = ANY(%s) OR body #>> '{current,evidence_id}' = ANY(%s)'''
UPSERT = '''INSERT INTO bts_trio.candidates(id,title,reason,status,body) VALUES(%s,%s,%s,%s,%s)
ON CONFLICT(id) DO UPDATE SET title=EXCLUDED.title,reason=EXCLUDED.reason,
status=EXCLUDED.status,body=EXCLUDED.body'''
LINK = '''INSERT INTO bts_trio.candidate_sources(candidate_id,record_id) VALUES(%s,%s)
ON CONFLICT DO NOTHING'''


def load_candidates():
    snapshot = build_snapshot()
    return snapshot['records'] + snapshot.get('reentries', [])


def prepare(candidate, records):
    observations = {}
    for key in ('previous', 'current', 'last_ranked'):
        item = candidate.get(key)
        if item is None:
            continue
        row = records.get(item['id'])
        if not row or row[2] != 'chart':
            raise ValueError('candidate_evidence_missing')
        body = row[5]
        if (body.get('week') != item['week'] or body.get('rank') != item['rank']
                or row[4] != item['source_url'] or row[3] != item['source_name']):
            raise ValueError('candidate_evidence_mismatch')
        observations[key] = {'evidence_id': item['id']}
    if not {'previous', 'current'} <= set(observations):
        raise ValueError('candidate_pair_missing')
    if candidate.get('type') == 'reentry' and 'last_ranked' not in observations:
        raise ValueError('candidate_exit_history_missing')
    body = {'detector': DETECTOR, 'chart': candidate['chart'], 'market': candidate['market'],
            'type': candidate.get('type', 'rank_change'), **observations}
    return candidate['id'], candidate['title'], candidate['reason'], body


def synchronize_candidates(conn, candidates, rows, apply=False):
    from psycopg.types.json import Jsonb
    prepared = [prepare(c, {r[0]: r for r in rows}) for c in candidates]
    if len({c[0] for c in prepared}) != len(prepared):
        raise ValueError('duplicate_candidate')
    if not prepared:
        return {'candidate_count': 0, 'candidate_readback_verified': bool(apply)}
    ids = [c[0] for c in prepared]
    current_ids = [c[3]['current']['evidence_id'] for c in prepared]
    existing = {r[0]: r for r in conn.execute(SELECT, (ids, current_ids))}
    manual_pairs = {(r[4].get('previous', {}).get('evidence_id'), r[4].get('current', {}).get('evidence_id'))
                    for r in existing.values() if r[4].get('detector') != DETECTOR}
    expected, links = {}, set()
    preserved = 0
    for rid, title, reason, body in prepared:
        old = existing.get(rid)
        pair = (body['previous']['evidence_id'], body['current']['evidence_id'])
        if (old and old[4].get('detector') != DETECTOR) or pair in manual_pairs:
            preserved += 1
            continue
        same = old and (old[1], old[2], old[4]) == (title, reason, body)
        status = old[3] if old and (same or old[3] == 'dismissed') else 'pending'
        expected[rid] = (rid, title, reason, status, body)
        source_ids = {body[k]['evidence_id'] for k in ('previous', 'current', 'last_ranked') if k in body}
        links.update((rid, eid) for eid in source_ids)
        if apply:
            if not same:
                conn.execute(UPSERT, (rid, title, reason, status, Jsonb(body)))
            for eid in sorted(source_ids):
                conn.execute(LINK, (rid, eid))
    if apply and expected:
        after = {r[0]: r for r in conn.execute(SELECT, (list(expected), []))}
        actual_links = set(conn.execute('SELECT candidate_id,record_id FROM bts_trio.candidate_sources WHERE candidate_id = ANY(%s)', (list(expected),)))
        if any(after.get(rid) != value for rid, value in expected.items()) or not links <= actual_links:
            raise ValueError('candidate_readback_mismatch')
    return {'candidate_count': len(expected), 'manual_candidates_preserved': preserved,
            'candidate_source_count': len(links), 'candidate_readback_verified': bool(apply)}
