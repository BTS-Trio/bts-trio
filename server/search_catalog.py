"""One searchable view of repository records; original datasets stay intact."""
import hashlib
import json
from datetime import date

from pydantic import BaseModel, ConfigDict
from fastapi import HTTPException

from .evidence import local_records, load_evidence, project_url
from .evidence_search import filter_records, named_in, normalize
from .knowledge import ALIASES, metadata_documents
from .news import ROOT, utc_now
from .catalog_database import read_catalog, public_chart_history
from .radar_evidence import load_radar_evidence


class SearchRecord(BaseModel):
    model_config = ConfigDict(extra='allow')
    id: str
    title: str
    kind: str
    category: str = ''
    record: str
    source: str
    url: str
    event_date: str | None = None
    verified_on: str | None = None


def day(value):
    try:
        return date.fromisoformat(str(value)[:10]).isoformat()
    except ValueError:
        return None


def catalog(*, db_result=None):
    # DB chart/reference IDs win; unrelated repository records stay available.
    warnings = []
    db_rows, db_state = read_catalog() if db_result is None else db_result
    if db_rows is None and db_state != 'not_configured':
        warnings.append('차트·근거 DB 조회 실패: 파일 자료로 대신 표시합니다. 최신 DB 반영 여부는 미확인입니다.')
    registered = {}
    if project_url:
        try:
            registered.update({row.id: row for row in load_evidence()})
        except HTTPException:
            warnings.append('등록 자료 DB 연결 실패: 저장소에 포함된 자료를 사용합니다.')
    registered.update({row.id: row for row in local_records})
    rows = [row.model_dump(mode='json') | {'aliases': row.aliases, 'dataset': '등록 근거',
             'review_status': 'source_checked', 'human_review': 'pending',
             'data_source': 'json' if any(local.id == row.id for local in local_records) else 'supabase'}
            for row in registered.values()]
    team_path = ROOT/'public/data/bts_song_catalog.json'
    if not team_path.exists():
        team_path = ROOT/'dist/data/bts_song_catalog.json'
    team = json.loads(team_path.read_text(encoding='utf-8-sig'))
    analysis_path = team_path.with_name('bts_t08_analysis.json')
    if analysis_path.is_file():
        analysis = json.loads(analysis_path.read_text(encoding='utf-8'))
        for section in ('chart_observations', 'analysis_reports'):
            team[section] = analysis.get(section, [])
    for section, kind, category in [('songs', 'track', '곡 발매 기록'), ('charts', 'chart', '차트 기록'),
                                     ('chart_observations', 'chart', '차트 주간 기록'),
                                     ('analysis_reports', 'analysis_report', '분석리포트'),
                                     ('research_records', 'content', '조사·활동 기록'),
                                     ('source_registry', 'source', '출처 목록')]:
        for item in team.get(section, []):
            when = item.get('release_date') or item.get('date')
            details = [item.get('note'), item.get('verification_note')]
            if section == 'songs':
                details.insert(0, f"곡 ID {item.get('song_id', '')} · 발매일 {when or '미등록'} ({item.get('date_precision', '정밀도 미등록')})")
            if section == 'charts':
                details.insert(0, f"{item.get('chart', '')} · {item.get('country', '')} · 최고 순위 {item.get('peak_position', '미기록')} · 차트 진입 {item.get('weeks_on_chart', '미기록')}주")
            elif section == 'chart_observations':
                details.insert(0, f"{item['chart']} · {item['period_start']}~{item['period_end']} 집계 · {item['rank']}위")
            text = ' '.join(str(value) for value in [item['title'], item.get('record_type'), *details] if value)
            topics = ['achievements'] if kind == 'chart' or any(t in text.casefold() for t in ['그래미', 'grammy']) else []
            rows.append({**item, 'kind': kind, 'category': category, 'record': text,
                         'source': item.get('source') or '팀 정리 자료 · 등록 출처',
                         'url': item.get('source_url') or item.get('url') or '',
                         'event_date': day(when),
                         'verified_on': day(item.get('checked_on')) if section == 'chart_observations' else None,
                         'review_status': 'pending', 'dataset': '팀 정리 자료', 'topic_ids': topics})
    for item in metadata_documents(include_database=True):
        rows.append({**item, 'category': {'music': '음악 자료', 'news': '기사 제목', 'video': '공식 영상 제목'}[item['kind']],
                     'event_date': day(item.get('date')), 'verified_on': None, 'dataset': '수집 자료'})
    try:
        known_ids = {row['id'] for row in rows}
        rows.extend(row for row in load_radar_evidence() if row['id'] not in known_ids)
    except (OSError, ValueError, KeyError, TypeError):
        warnings.append('레이더의 주차 근거 자료를 읽지 못했습니다. 일부 후보의 근거 상세는 미연결일 수 있습니다.')
    for row in rows:
        row.setdefault('data_source', 'json')
    prepared = []
    bundled = {row['id']: row for row in rows if row.get('id')}
    for item in db_rows or []:
        when = item.get('event_date') or item.get('award_date') or item.get('week') or item.get('date')
        details = [item.get('record'), item.get('note'), item.get('verification_note')]
        if item['kind'] == 'chart':
            details.insert(0, f"{item.get('chart', '')} {item.get('country') or item.get('market', '')} "
                              f"주간 순위 {item.get('rank', '미기록')} 최고 순위 {item.get('peak_position', '미기록')}")
        prepared_row = {**item, 'category': item.get('category') or ('차트 기록' if item['kind'] == 'chart' else '등록 근거'),
                         'record': ' '.join(str(value) for value in [item['title'], *details] if value),
                         'event_date': day(when), 'verified_on': day(item.get('verified_on')),
                         'dataset': '공동 DB 자료',
                         'topic_ids': item.get('topic_ids') or (['achievements'] if item['kind'] in ('chart', 'grammy') else [])}
        # A DB summary can predate a checked-in weekly series. Preserve DB fields,
        # and supplement only the matching record's missing series with explicit provenance.
        original = bundled.get(item['id'], {})
        if (item['kind'] == 'chart' and not item.get('chart_history')
                and original.get('title') == item.get('title')
                and original.get('chart') == item.get('chart')
                and all(item.get(key) is None or original.get(key) == item[key]
                        for key in ('peak_position', 'weeks_on_chart'))):
            history = public_chart_history(original.get('chart_history'))
            if history:
                prepared_row.update(chart_history=history, chart_history_data_source='json')
        prepared.append(prepared_row)
    unique = {}
    for row in prepared + rows:
        if not row.get('id') or row.get('is_demo'):
            continue
        text = normalize(' '.join(str(row.get(k) or '') for k in ['title', 'record', 'source']))
        aliases = list(row.get('aliases', []))
        for korean, english in ALIASES:
            if named_in(text, english) or named_in(text, korean):
                aliases.extend([korean, english])
        row['aliases'] = sorted(set(aliases))
        unique.setdefault(row['id'], row)
    return list(unique.values()), warnings


def catalog_status():
    db_result = read_catalog()
    rows, warnings = catalog(db_result=db_result)
    counts = {}
    for row in rows:
        source = row.get('data_source', 'json')
        counts[source] = counts.get(source, 0) + 1
    return {'catalog_count': len(rows), 'data_source_counts': counts,
            'database_state': db_result[1],
            'database_scope': ['chart', 'reference', 'news', 'video', 'music'],
            'warnings': warnings, 'checked_at': utc_now(),
            'human_review_required': True,
            'note': 'DB 조회와 원문 검증·사람 승인은 별개입니다. 파일 자료도 함께 포함합니다.'}


def search_catalog(question):
    rows, warnings = catalog()
    found = filter_records(rows, question)
    counts = {}
    for row in rows:
        counts[row['dataset']] = counts.get(row['dataset'], 0) + 1
    fingerprint = hashlib.sha256(json.dumps(rows, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
    index = {'method': 'shared DB with repository fallback; normalized keyword and alias matching',
             'fingerprint': fingerprint, 'built_at': utc_now(), 'source_counts': counts}
    return found, index, {'catalog_count': len(rows), 'returned_count': len(found), 'warnings': warnings}
