"""One searchable view of repository records; original datasets stay intact."""
import hashlib
import json
from datetime import date, timedelta

from pydantic import BaseModel, ConfigDict
from fastapi import HTTPException

from .evidence import local_records, load_evidence, project_url
from .evidence_search import filter_records, named_in, normalize
from .impact_metadata import bundled_impact_metadata, supplement_impact_metadata
from .knowledge import ALIASES, metadata_documents
from .news import ROOT, utc_now
from .catalog_database import read_catalog, public_chart_history
from .radar_evidence import load_radar_evidence
from .activities import served_activities
from .chart_observations import load_weekly_observations, weekly_observation_text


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


def connect_weekly_charts(records):
    countries = {'미국': 'US', '일본': 'JP', '한국': 'KR', '캐나다': 'CA'}

    def chart_key(row):
        country = row.get('country') or row.get('market')
        return normalize(row['title']), row.get('chart'), countries.get(country, country)

    summaries = {}
    weeks = {}
    for row in records.values():
        if row['kind'] == 'chart' and row.get('rank') is None:
            summaries.setdefault(chart_key(row), row)
        elif row['kind'] == 'chart_observation':
            rank = row.get('rank')
            if row.get('event_date') and type(rank) is int and rank > 0:
                weeks.setdefault(chart_key(row), {})[row['event_date']] = row

    for key, observations in weeks.items():
        dates = sorted(observations)
        latest = observations[dates[-1]]
        summary = summaries.get(key)
        if summary is None:
            entity_id = latest.get('song_id') or latest.get('album_id')
            chart_code = latest.get('chart_code')
            if not entity_id or not chart_code:
                continue
            summary_id = f"SERIES-{entity_id}-{chart_code}"
            summary = {**latest, 'id': summary_id, 'kind': 'chart', 'rank': None}
            records[summary_id] = summary
        existing = summary.get('chart_history') or {}
        merged = {}
        existing_dates = existing.get('dates')
        if existing and not existing_dates:
            start = date.fromisoformat(existing['start_date'])
            existing_dates = [(start + timedelta(weeks=index)).isoformat()
                              for index in range(len(existing.get('positions', [])))]
        for index, week in enumerate(existing_dates or []):
            if index >= len(existing.get('positions', [])):
                break
            merged[week] = {
                'rank': existing['positions'][index],
                'id': (existing.get('evidence_ids') or [summary['id']] * len(existing_dates))[index],
                'source': existing.get('source') or summary.get('source'),
                'url': existing.get('source_url') or summary.get('url'),
                'data_source': summary.get('chart_history_data_source', 'database'),
            }
        for week, row in observations.items():
            previous = merged.get(week)
            if (previous is None or (row.get('data_source') == 'database'
                                     and previous.get('data_source') != 'database')):
                merged[week] = row
        dates = sorted(merged)
        latest = merged[dates[-1]]
        summary['chart_history'] = {
            'start_date': dates[0], 'end_date': dates[-1], 'dates': dates,
            'positions': [merged[week]['rank'] for week in dates],
            'evidence_ids': [merged[week]['id'] for week in dates],
            'source': latest.get('source') or summary.get('source') or '등록 차트 출처',
            'source_url': latest.get('url') or summary.get('url') or '',
        }
        sources = {entry.get('data_source', 'json') for entry in merged.values()}
        summary['chart_history_data_source'] = next(iter(sources)) if len(sources) == 1 else 'mixed'
        summary['event_date'] = summary.get('event_date') or dates[-1]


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
    impact_metadata = bundled_impact_metadata()
    rows = [supplement_impact_metadata(row, impact_metadata.get(row['id'], {})) for row in rows]
    team_path = ROOT/'public/data/bts_song_catalog.json'
    if not team_path.exists():
        team_path = ROOT/'dist/data/bts_song_catalog.json'
    team = json.loads(team_path.read_text(encoding='utf-8-sig'))
    team['chart_observations'] = load_weekly_observations(ROOT)
    for section, kind, category in [('songs', 'track', '곡 발매 기록'), ('charts', 'chart', '차트 기록'),
                                     ('chart_observations', 'chart_observation', '차트 주간 기록'),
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
                details.insert(0, weekly_observation_text(item))
            text = ' '.join(str(value) for value in [item['title'], item.get('record_type'), *details] if value)
            topics = ['achievements'] if kind in ('chart', 'chart_observation') or any(t in text.casefold() for t in ['그래미', 'grammy']) else []
            rows.append({**item, 'kind': kind, 'category': category, 'record': text,
                         'source': item.get('source') or '팀 정리 자료 · 등록 출처',
                         'url': item.get('source_url') or item.get('url') or '',
                         'event_date': day(when),
                         'verified_on': None,
                         'review_status': 'pending',
                         'dataset': '공식 주간 차트' if kind == 'chart_observation' else '팀 정리 자료',
                         'topic_ids': topics})
    for item in metadata_documents(include_database=True):
        rows.append({**item, 'category': {'music': '음악 자료', 'news': '기사 제목', 'video': '공식 영상 제목'}[item['kind']],
                     'event_date': day(item.get('date')), 'verified_on': None, 'dataset': '수집 자료'})
    for item in served_activities()['records']:
        rows.append({**item, 'dataset': '공식 영상 기반 활동 자료'})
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
        details = [item.get('record'), item.get('note'), item.get('verification_note')]
        kind = item['kind']
        when = item.get('event_date') or item.get('award_date') or item.get('date') or item.get('week')
        if kind == 'chart_observation':
            details.insert(0, weekly_observation_text(item))
        elif kind == 'chart':
            if item.get('rank') is not None:
                details.insert(0, f"기록 순위 {item['rank']}")
            details.insert(0, f"{item.get('chart', '')} {item.get('country') or item.get('market', '')} "
                              f"최고 순위 {item.get('peak_position') or '미기록'}")
        category = {'chart': '차트 기록', 'chart_observation': '차트 주간 기록'}.get(kind, '등록 근거')
        prepared_row = {**item, 'category': item.get('category') or category,
                         'record': ' '.join(str(value) for value in [item['title'], *details] if value),
                          'event_date': None if item.get('date_basis') == 'video_publication_not_event_date' else day(when),
                          'verified_on': day(item.get('verified_on')),
                         'dataset': '공동 DB 자료',
                         'topic_ids': item.get('topic_ids') or (['achievements'] if kind in ('chart', 'chart_observation', 'grammy') else [])}
        # A DB summary can predate a checked-in weekly series. Preserve DB fields,
        # and supplement only the matching record's missing series with explicit provenance.
        original = bundled.get(item['id'], {})
        if (item['kind'] == 'chart'
                and original.get('title') == item.get('title')
                and original.get('chart') == item.get('chart')
                and all(item.get(key) is None or original.get(key) == item[key]
                        for key in ('peak_position', 'weeks_on_chart'))):
            history = public_chart_history(original.get('chart_history'))
            if history:
                database_history = public_chart_history(item.get('chart_history'))
                if database_history:
                    merged = {}
                    for source_history, source_name in ((history, 'json'), (database_history, 'database')):
                        source_dates = source_history.get('dates') or []
                        for index, week in enumerate(source_dates):
                            merged[week] = {
                                'rank': source_history['positions'][index],
                                'evidence_id': (source_history.get('evidence_ids') or [item['id']] * len(source_dates))[index],
                                'source': source_history.get('source') or item.get('source'),
                                'source_url': source_history.get('source_url') or item.get('url'),
                                'data_source': source_name,
                            }
                    dates = sorted(merged)
                    latest = merged[dates[-1]]
                    prepared_row.update(
                        chart_history={
                            'start_date': dates[0], 'end_date': dates[-1], 'dates': dates,
                            'positions': [merged[week]['rank'] for week in dates],
                            'evidence_ids': [merged[week]['evidence_id'] for week in dates],
                            'source': latest['source'], 'source_url': latest['source_url'],
                        },
                        chart_history_data_source=(
                            'database' if all(merged[week]['data_source'] == 'database' for week in dates)
                            else 'json' if all(merged[week]['data_source'] == 'json' for week in dates)
                            else 'mixed'
                        ),
                    )
                else:
                    prepared_row.update(chart_history=history, chart_history_data_source='json')
        prepared.append(prepared_row)
        prepared.append(supplement_impact_metadata(prepared_row, original))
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
    # The achievements dataset intentionally exposes Circle Album only.
    # Older radar evidence can still contain Circle Digital observations;
    # omit those (and any other non-album Circle entries) from this catalog.
    unique = {
        record_id: row for record_id, row in unique.items()
        if not (str(row.get('chart_code') or '').startswith('circle-')
                and row.get('chart_code') != 'circle-album')
    }
    connect_weekly_charts(unique)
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
