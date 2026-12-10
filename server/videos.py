"""Official channel feed metadata only; no video downloads or truth approval."""
import re
import xml.etree.ElementTree as ET
from pathlib import Path

from .news import ROOT, atomic_json, clean_text, published_time, read_json, request_bytes, utc_now

ARCHIVE = ROOT / 'public/data/bts_videos.json'
CHANNELS = {'UCLkAepWjdylmXSltofFvsYQ': 'BANGTANTV',
            'UC3IZKseVpdzPSBaWxBxundA': 'HYBE LABELS'}
NS = {'a': 'http://www.w3.org/2005/Atom', 'yt': 'http://www.youtube.com/xml/schemas/2015'}
RELATED = re.compile(r'\b(BTS|BANGTAN|JUNG\s*KOOK|JIMIN|J[- ]?HOPE|SUGA|AGUST\s*D|RM|JIN)\b|방탄|정국|지민|남준|석진|윤기|호석|태형', re.I)


def fetch_channel(channel_id, requester=request_bytes):
    name = CHANNELS[channel_id]
    feed_url = 'https://www.youtube.com/feeds/videos.xml?channel_id=' + channel_id
    raw = requester(feed_url)
    if b'<!DOCTYPE' in raw.upper() or b'<!ENTITY' in raw.upper():
        raise ValueError('unsupported_xml')
    root = ET.fromstring(raw)
    # YouTube's feed-level ID may omit the UC prefix; entry IDs keep it.
    if root.tag != '{' + NS['a'] + '}feed' or root.findtext('yt:channelId', namespaces=NS) not in {channel_id, channel_id[2:]}:
        raise ValueError('channel_mismatch')
    rows = []
    for entry in root.findall('a:entry', NS):
        video_id = entry.findtext('yt:videoId', '', NS)
        title = clean_text(entry.findtext('a:title', '', NS))
        date = published_time(entry.findtext('a:published', '', NS))
        if (not re.fullmatch(r'[A-Za-z0-9_-]{11}', video_id) or not title or not date
                or entry.findtext('yt:channelId', '', NS) != channel_id):
            continue
        if name == 'HYBE LABELS' and not RELATED.search(title):
            continue
        rows.append({'id': video_id, 'title': title, 'published_at': date,
                     'source_updated_at': published_time(entry.findtext('a:updated', '', NS)),
                     'channel_id': channel_id, 'channel_name': name,
                     'url': 'https://www.youtube.com/watch?v=' + video_id,
                     'thumbnail_url': 'https://i.ytimg.com/vi/' + video_id + '/hqdefault.jpg',
                     'source_feed_url': feed_url, 'collected_at': utc_now(),
                     'review_status': 'unreviewed'})
    return rows


def build_archive(path=ARCHIVE, requester=request_bytes):
    path = Path(path)
    previous = read_json(path) if path.exists() else {}
    records = {v['id']: v for v in previous.get('videos', [])
               if v.get('channel_id') in CHANNELS and re.fullmatch(r'[A-Za-z0-9_-]{11}', v.get('id', ''))}
    states = {}
    for channel_id, name in CHANNELS.items():
        try:
            rows = fetch_channel(channel_id, requester)
            for video in rows:
                old = records.get(video['id'])
                if old and all(old.get(k) == video.get(k) for k in video if k != 'collected_at'):
                    video['collected_at'] = old['collected_at']
                records[video['id']] = video
            states[channel_id] = {'name': name, 'status': 'ok', 'fetched_count': len(rows)}
        except (RuntimeError, ValueError, OSError, ET.ParseError):
            states[channel_id] = {'name': name, 'status': 'error', 'fetched_count': 0}
    succeeded = sum(s['status'] == 'ok' for s in states.values())
    videos = sorted(records.values(), key=lambda v: v['published_at'], reverse=True)[:250]
    payload = {'schema_version': 1, 'status': 'ok' if succeeded == 2 else 'partial' if succeeded else 'error',
               'last_attempt_at': utc_now(),
               'last_successful_fetch_at': utc_now() if succeeded else previous.get('last_successful_fetch_at'),
               'sources': states, 'total_count': len(videos), 'videos': videos}
    atomic_json(path, payload)
    return payload


def served_videos():
    for path in (ARCHIVE, ROOT / 'dist/data/bts_videos.json'):
        if path.exists():
            data = read_json(path)
            if isinstance(data.get('videos'), list):
                return data
    return {'status': 'not_collected', 'total_count': 0, 'videos': [], 'sources': {}}
