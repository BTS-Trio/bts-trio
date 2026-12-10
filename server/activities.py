"""Collect activity metadata from the existing official YouTube feed archive.

An upload about a concert is evidence of a published video, not a confirmed
concert date or an extracted schedule. No captions, article bodies or images
are copied into these records.
"""
import hashlib
import json
import re
from pathlib import Path

from . import database
from .news import ROOT, atomic_json, clean_text, published_time, read_json, utc_now
from .videos import CHANNELS, ARCHIVE as VIDEO_ARCHIVE

ARCHIVE = ROOT / 'public/data/bts_activities.json'
PROVIDER = 'official_youtube_feed'
RULE_VERSION = 1


def classify(title):
    if re.search(r'pop.?up|exhibition|팝업|전시', title, re.I):
        return 'popup', '팝업·전시 관련 영상'
    if re.search(r'\btour\b|concert|live viewing|live performance|stage cam|festival|muster|fan.?meet|공연|콘서트|팬미팅|투어|무대', title, re.I):
        return 'performance', '공연·투어 관련 영상'
    for pattern, label in [
        (r'preview|trailer|teaser|예고', '공식 예고 영상'),
        (r'vlog|브이로그', '브이로그'),
        (r'interview|인터뷰|토크', '인터뷰·토크'),
        (r'choreography|practice|안무|연습', '안무·연습 영상'),
        (r'episode|bangtan.?bomb|sketch|behind|비하인드', '비하인드·스케치'),
    ]:
        if re.search(pattern, title, re.I):
            return 'content', label
    return 'content', '공식 영상·콘텐츠'


def from_video(video):
    vid, channel = video.get('id'), video.get('channel_id')
    title = clean_text(video.get('title', ''))
    published = published_time(video.get('published_at'))
    if (video.get('is_demo') or channel not in CHANNELS or not title or not published
            or not isinstance(vid, str) or not re.fullmatch(r'[A-Za-z0-9_-]{11}', vid)):
        return None
    section, label = classify(title)
    return {
        'id': 'ACTIVITY-YOUTUBE-' + vid,
        'title': title, 'kind': 'performance' if section == 'performance' else 'content',
        'category': label, 'activity_section': section, 'activity_type': label,
        'record_type': '공식 영상 기반 활동 자료',
        'record': f'{CHANNELS[channel]}에 공개된 {label}입니다. 영상 업로드일 기준이며 실제 행사 일정·영상 내용은 별도 확인이 필요합니다.',
        'source': CHANNELS[channel], 'source_url': 'https://www.youtube.com/watch?v=' + vid,
        'url': 'https://www.youtube.com/watch?v=' + vid,
        'video_id': vid, 'channel_id': channel,
        'published_at': published, 'date': published[:10], 'event_date': None,
        'date_basis': 'video_publication_not_event_date',
        'source_updated_at': published_time(video.get('source_updated_at')),
        'collected_at': video.get('collected_at') or utc_now(),
        'collection_provider': PROVIDER, 'classification_version': RULE_VERSION,
        'review_status': 'pending', 'human_review': 'pending', 'verified_on': None,
        'topic_ids': ['content'],
    }


def build_archive(path=ARCHIVE, video_payload=None):
    path = Path(path)
    videos = read_json(VIDEO_ARCHIVE) if video_payload is None else video_payload
    previous = read_json(path) if path.exists() else {}
    records = {r['id']: r for r in previous.get('records', [])
               if r.get('collection_provider') == PROVIDER and from_video({
                   'id': r.get('video_id'), 'title': r.get('title'),
                   'channel_id': r.get('channel_id'), 'published_at': r.get('published_at')})}
    new = changed = 0
    for video in videos.get('videos', []):
        row = from_video(video)
        if row is None:
            continue
        semantic = {k: v for k, v in row.items() if k != 'collected_at'}
        row['content_hash'] = hashlib.sha256(json.dumps(semantic, ensure_ascii=False, sort_keys=True).encode()).hexdigest()
        old = records.get(row['id'])
        if old and old.get('content_hash') == row['content_hash']:
            row['collected_at'] = old['collected_at']
        new += old is None
        changed += old is not None and old.get('content_hash') != row['content_hash']
        records[row['id']] = row
    rows = sorted(records.values(), key=lambda r: (r['published_at'], r['id']), reverse=True)
    source_ok = videos.get('status') in ('ok', 'partial')
    payload = {'schema_version': 1, 'status': videos.get('status', 'not_collected'),
               'collection_provider': PROVIDER, 'coverage': 'official_feed_videos_not_complete_event_schedule',
               'last_attempt_at': utc_now(),
               'last_successful_fetch_at': videos.get('last_successful_fetch_at') if source_ok else previous.get('last_successful_fetch_at'),
               'sources': videos.get('sources', {}), 'total_count': len(rows),
               'new_count': new, 'changed_count': changed, 'records': rows,
               'human_review_required': True}
    atomic_json(path, payload)
    return payload


def served_activities(include_database=True):
    payload = {'status': 'not_collected', 'records': [], 'total_count': 0}
    for path in (ARCHIVE, ROOT / 'dist/data/bts_activities.json'):
        if path.exists():
            payload = read_json(path)
            break
    # Other reference records (including global impact) never enter this archive.
    db_rows = database.load_bodies('reference') if include_database else None
    selected = [r for r in db_rows or [] if r.get('collection_provider') == PROVIDER and not r.get('is_demo')]
    public_fields = {'id', 'title', 'kind', 'category', 'activity_section', 'activity_type',
                     'record_type', 'record', 'source', 'source_url', 'url', 'video_id', 'channel_id',
                     'published_at', 'date', 'event_date', 'date_basis', 'source_updated_at',
                     'collected_at', 'collection_provider', 'classification_version',
                     'review_status', 'human_review', 'verified_on', 'topic_ids', 'content_hash'}
    unique = {}
    for source, items in [('json', payload.get('records', [])), ('database', selected)]:
        for row in items:
            if row.get('collection_provider') == PROVIDER and not row.get('is_demo'):
                unique[row['id']] = {**{k: v for k, v in row.items() if k in public_fields}, 'data_source': source}
    rows = sorted(unique.values(), key=lambda r: (r.get('published_at') or '', r['id']), reverse=True)
    counts = {key: sum(r['data_source'] == key for r in rows) for key in ('database', 'json')}
    return {**payload, 'records': rows, 'total_count': len(rows), 'data_source_counts': counts,
            'database_state': 'not_checked' if not include_database else 'unavailable' if db_rows is None else 'connected',
            'collection_metadata_source': 'json_snapshot', 'human_review_required': True}
