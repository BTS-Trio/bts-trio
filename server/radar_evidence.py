"""Expose only source-linked observations actually referenced by file radar candidates."""
import json
import re
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT/'data/team/tae_chart_award_evidence.json'
RADAR = Path(__file__).with_name('tae_chart_radar.json')


def load_radar_evidence(source_path=SOURCE, radar_path=RADAR):
    source = json.loads(source_path.read_text(encoding='utf-8-sig'))
    radar = json.loads(radar_path.read_text(encoding='utf-8-sig'))
    if not isinstance(source, list) or not isinstance(radar.get('records'), list):
        raise ValueError('radar evidence input invalid')
    expected = {}
    for candidate in radar['records'] + radar.get('reentries', []):
        if not isinstance(candidate, dict):
            raise ValueError('invalid radar candidate')
        for field in ('last_ranked', 'previous', 'current'):
            observation = candidate.get(field)
            if observation is None:
                continue
            if not isinstance(observation, dict):
                raise ValueError('invalid radar observation')
            rid = observation['id']
            if rid in expected and expected[rid] != observation:
                raise ValueError('conflicting radar observation')
            expected[rid] = observation
    by_id = {}
    for row in source:
        if not isinstance(row, dict):
            raise ValueError('invalid radar source row')
        rid = row.get('evidence_id')
        if rid not in expected:
            continue
        if rid in by_id and by_id[rid] != row:
            raise ValueError('duplicate radar evidence conflict')
        by_id[rid] = row
    if expected.keys() - by_id.keys():
        raise ValueError('radar evidence is missing')
    result = []
    for rid, observation in expected.items():
        row = by_id[rid]
        if not re.fullmatch(r'[A-Za-z0-9_-]{2,150}', rid) or row.get('record_type') != 'weekly_chart':
            raise ValueError('invalid radar evidence id or type')
        def text(field):
            value = row.get(field)
            if not isinstance(value, str) or not value.strip() or len(value) > 1000:
                raise ValueError('invalid public radar field')
            return value.strip()
        week = text('reference_date')
        if date.fromisoformat(week).isoformat() != week:
            raise ValueError('invalid radar evidence date')
        off_chart = row.get('chart_status') == 'out_of_chart'
        if row.get('chart_status', 'ranked') not in ('ranked', 'out_of_chart'):
            raise ValueError('invalid radar chart status')
        rank = None if off_chart and row.get('rank') in (None, '') else int(text('rank'))
        if (off_chart and rank is not None) or (not off_chart and (rank is None or not 1 <= rank <= 1000)):
            raise ValueError('invalid radar evidence rank')
        address = text('source_url')
        url = urlsplit(address)
        if (url.scheme != 'https' or not url.hostname or url.username or url.password
                or any(char.isspace() or char == chr(92) for char in address)):
            raise ValueError('invalid radar evidence URL')
        if any(observation.get(key) != value for key, value in
               [('week', week), ('rank', rank), ('source_url', address), ('source_name', text('source_name'))]):
            raise ValueError('radar and evidence disagree')
        start, end = row.get('period_start'), row.get('period_end')
        if bool(start) != bool(end) or (start and date.fromisoformat(end)-date.fromisoformat(start) != timedelta(days=6)):
            raise ValueError('invalid radar observation period')
        title, chart = text('title'), text('chart_or_award')
        record = {'id':rid, 'title':title, 'kind':'chart_exit' if off_chart else 'chart',
                  'category':'차트 순위권 밖 기록' if off_chart else '차트 주간 기록',
                  'record':f"{title} · {chart} · {week} · {'순위권 밖' if off_chart else str(rank)+'위'}. 저장 자료이며 원문 대조가 필요합니다.",
                  'chart':chart, 'chart_code':text('chart_code'), 'market':text('market'),
                  'event_date':week, 'week':week, 'date_type':text('date_type'),
                  'rank':rank, 'chart_status':'out_of_chart' if off_chart else 'ranked',
                  'source':text('source_name'), 'url':address, 'source_url':address,
                  'data_source':'json', 'dataset':'레이더 연결 보관 자료',
                  'topic_ids':['achievements'], 'verified_on':None,
                  'review_status':'pending', 'human_review':'pending'}
        for field in ('song_id', 'album_id', 'entity_type', 'period_start', 'period_end'):
            if isinstance(row.get(field), str) and 0 < len(row[field]) <= 200:
                record[field] = row[field]
        result.append(record)
    return result
