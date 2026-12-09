"""Offline delivery checks; no model downloads, paid AI or production writes."""
import argparse
import ast
import json
import tempfile
from pathlib import Path

from server.main import app
from server.research_core import ResearchStore
from server.pipeline import run_job
from server.bert_adapter import status as bert_status
from server.search_catalog import catalog
from server.radar_evidence import load_radar_evidence, RADAR


def check(output):
    output = Path(output)
    output.mkdir(parents=True, exist_ok=True)
    comparisons = []
    with tempfile.TemporaryDirectory() as directory:
        store = ResearchStore(Path(directory) / 'delivery.sqlite3')
        first = store.bootstrap()
        again = store.bootstrap()
        assert again['inserted'] == 0 and again['updated'] == 0
        rows = [r for r in store.list('record')
                if r.get('metric_scope') == 'chart_summary' and r.get('peak_position') is not None][:10]
        assert len(rows) == 10
        for row in rows:
            value = row['peak_position']
            for field, expected, verdict in [('peak_position', value, 'match'),
                                             ('peak_position', value + 1, 'mismatch'),
                                             ('current_week_rank', 1, 'insufficient')]:
                result = store.verify(row['id'], field, expected)
                assert result['verdict'] == verdict
                comparisons.append({**{key: result[key] for key in
                    ('record_id','field','expected','actual','verdict','human_review','scope')},
                    'source_url': row['url'], 'case_type': 'synthetic_input_against_saved_record'})
        draft = store.make_draft(['G-02'])
        assert not store.draft_review_packet(draft['id'])['ready_to_export']
        store.review('record', 'G-02', 'rejected', 'synthetic_test_reviewer', 'Synthetic rejection only')
        store.review('record', 'G-02', 'correction_requested', 'synthetic_test_reviewer', 'Synthetic correction only')
        events = store.audit_log()
        assert len([event for event in events if event['event'] == 'claim_compared']) == 30
        job = run_job(store)
        assert job['status'] == 'completed'
        research = {'first_import': first, 'repeat_import': again,
                    'draft_export_blocked': True, 'draft_generator': draft['generator'],
                    'review_events_retained': True, 'job_status': job['status']}
    all_rows, warnings = catalog(db_result=(None, 'not_configured'))
    index = {row['id']: row for row in all_rows}
    radar = json.loads(RADAR.read_text(encoding='utf-8'))
    required = {row[key]['id'] for row in radar['records'] + radar.get('reentries', [])
                for key in ('last_ranked','previous','current') if row.get(key)}
    observations = {row['id'] for row in load_radar_evidence()}
    missing = sorted(required - index.keys())
    assert not missing and required <= observations
    schema = app.openapi()
    (output / 'api-openapi.json').write_text(json.dumps(schema, ensure_ascii=False, indent=2), encoding='utf-8')
    summary = {'checked_on_kst': '2026-12-09', 'status': 'passed',
        'scope': 'offline snapshot and temporary SQLite; not live deployment or external fact verification',
        'model_inference_performed': False, 'bert': bert_status(), 'research': research,
        'comparison_cases': comparisons, 'verdict_counts': {name: sum(c['verdict']==name for c in comparisons)
            for name in ('match','mismatch','insufficient')},
        'radar': {'candidate_count': len(radar['records'])+len(radar.get('reentries', [])),
                  'required_evidence_ids': len(required), 'missing_evidence_ids': missing,
                  'saved_catalog_count': len(all_rows), 'warnings': warnings},
        'api': {'path_count': len(schema['paths']), 'paths': sorted(schema['paths'])},
        'human_final_review': 'pending'}
    (output / 'remaining-checks.json').write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps({key: summary[key] for key in ('status','verdict_counts','radar','api','bert')}, ensure_ascii=True))
    return summary


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', default='docs/daily/2026-12-09')
    check(parser.parse_args().output)
