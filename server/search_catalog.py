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


def catalog():
    # Repository records are canonical; a configured database can add other IDs.
    warnings = []
    registered = {}
    if project_url:
        try:
            registered.update({row.id: row for row in load_evidence()})
        except HTTPException:
            warnings.append('등록 자료 DB 연결 실패: 저장소에 포함된 자료를 사용합니다.')
    registered.update({row.id: row for row in local_records})
    rows = [row.model_dump(mode='json') | {'aliases': row.aliases, 'dataset': '등록 근거',
             'review_status': 'source_checked'} for row in registered.values()]
    team_path = ROOT/'public/data/bts_song_catalog.json'
    if not team_path.exists():
        team_path = ROOT/'dist/data/bts_song_catalog.json'
    team = json.loads(team_path.read_text(encoding='utf-8-sig'))
    for section, kind, category in [('songs', 'track', '곡 발매 기록'), ('charts', 'chart', '차트 기록'),
                                     ('research_records', 'content', '조사·활동 기록'),
                                     ('source_registry', 'source', '출처 목록')]:
        for item in team.get(section, []):
            when = item.get('release_date') or item.get('date')
            details = [item.get('note'), item.get('verification_note')]
            if section == 'songs':
                details.insert(0, f"곡 ID {item.get('song_id', '')} · 발매일 {when or '미등록'} ({item.get('date_precision', '정밀도 미등록')})")
            if section == 'charts':
                details.insert(0, f"{item.get('chart', '')} · {item.get('country', '')} · 최고 순위 {item.get('peak_position', '미기록')} · 차트 진입 {item.get('weeks_on_chart', '미기록')}주")
            text = ' '.join(str(value) for value in [item['title'], item.get('record_type'), *details] if value)
            topics = ['achievements'] if kind == 'chart' or any(t in text.casefold() for t in ['그래미', 'grammy']) else []
            rows.append({**item, 'kind': kind, 'category': category, 'record': text,
                         'source': item.get('source') or '팀 정리 자료 · 등록 출처',
                         'url': item.get('source_url') or item.get('url') or '',
                         'event_date': day(when), 'verified_on': None,
                         'review_status': 'pending', 'dataset': '팀 정리 자료', 'topic_ids': topics})
    for item in metadata_documents():
        rows.append({**item, 'category': {'music': '음악 자료', 'news': '기사 제목', 'video': '공식 영상 제목'}[item['kind']],
                     'event_date': day(item.get('date')), 'verified_on': None, 'dataset': '수집 자료'})
    unique = {}
    for row in rows:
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


def search_catalog(question):
    rows, warnings = catalog()
    found = filter_records(rows, question)
    counts = {}
    for row in rows:
        counts[row['dataset']] = counts.get(row['dataset'], 0) + 1
    fingerprint = hashlib.sha256(json.dumps(rows, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
    index = {'method': 'repository catalog; normalized keyword and alias matching',
             'fingerprint': fingerprint, 'built_at': utc_now(), 'source_counts': counts}
    return found, index, {'catalog_count': len(rows), 'returned_count': len(found), 'warnings': warnings}
