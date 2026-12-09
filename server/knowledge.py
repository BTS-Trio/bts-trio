"""Portable TF-IDF index of collected metadata; not semantic LLM embeddings."""
import hashlib
import json
import math
import re
import sqlite3
import unicodedata
from collections import Counter
from contextlib import closing
from pathlib import Path

from . import database
from .news import ROOT, atomic_json, read_json, utc_now

INDEX = ROOT / 'public/data/bts_knowledge.json'
DATABASE = ROOT / 'var/knowledge.sqlite3'
ALIASES = [('골든', 'golden'), ('버터', 'butter'), ('다이너마이트', 'dynamite'),
           ('정국', 'jung kook'), ('지민', 'jimin'), ('제이홉', 'j-hope'),
           ('슈가', 'suga agust d'), ('뷔', 'v'), ('진', 'jin'), ('방탄소년단', 'bts')]
STOP = ['알려주세요', '알려줘', '보여주세요', '보여줘', '무엇인가요', '뭐야', '어떤', '관련', '내용',
        '수록곡', '트랙리스트', '앨범', '발매일', '발매', '최신', '최근', '공식', '뉴스', '기사', '영상', '동영상', '목록',
        'tracks', 'tracklist', 'album', 'release', 'latest', 'recent', 'news', 'video', 'videos', 'bts']


def normalize(text):
    return re.sub('[‐‑‒–—−]', '-', unicodedata.normalize('NFKC', str(text or '')).casefold())


def terms(text):
    words = re.findall(r'[a-z0-9]+(?:-[a-z0-9]+)*|[가-힣]+', normalize(text))
    return [piece for word in words for piece in
            ([word] + [word[i:i+2] for i in range(len(word)-1)] if re.fullmatch('[가-힣]{3,}', word) else [word])]


def query_text(question):
    value = normalize(question)
    for korean, english in ALIASES:
        value = re.sub(r'(?<![가-힣])' + korean + r'(?:의|은|는|을|를)?(?![가-힣])', english, value)
    for word in STOP:
        value = value.replace(word, ' ') if re.search('[가-힣]', word) else re.sub(r'\b'+word+r'\b', ' ', value)
    return re.sub(r'(?<=[가-힣])(?:인가요|은|는|을|를|의)(?=\s|[?？.!]|$)', '', value).strip(' ?？.!')


def metadata_documents(*, include_database=False):
    documents = []
    for source, filename, key in [('news', 'bts_news.json', 'articles'), ('video', 'bts_videos.json', 'videos'), ('music', 'bts_music.json', 'albums')]:
        path = ROOT / 'public/data' / filename
        if not path.exists():
            path = ROOT / 'dist/data' / filename
        payload = read_json(path)
        file_items = payload.get(key, [])
        db_items = (database.load_bodies(source) or []) if include_database else []
        # Keep file-only records and use the database version for matching IDs.
        items = [(item, 'json') for item in file_items]
        items.extend((item, 'database') for item in sorted(db_items, key=lambda row: row['id']))
        for item, provenance in items:
            if source == 'news':
                row = {'id': item['id'], 'title': item['title'], 'source': item.get('publisher', 'Google News RSS'),
                       'url': item['url'], 'date': item.get('published_at'),
                       'record': '수집 기사 제목: '+item['title']+'. 기사 본문과 사실 여부는 별도 확인이 필요합니다.'}
            elif source == 'video':
                row = {'id': 'VIDEO-'+item['id'], 'title': item['title'], 'source': item['channel_name'],
                       'url': item['url'], 'date': item.get('published_at'),
                       'record': '공식 채널 영상 제목: '+item['title']+'. 영상 내용과 자막을 분석한 결과는 아닙니다.'}
            else:
                track_list = [t['title'] for t in item.get('tracks', [])]
                edition = item.get('selected_release') or {}
                row = {'id': 'MUSIC-'+item['id'], 'title': item['title'], 'source': 'MusicBrainz',
                       'url': edition.get('url') or item['url'], 'date': item.get('first_release_date'),
                       'record': item['artist_name']+' / '+item['title']+' / 자료실 최초 발매일: '+(item.get('first_release_date') or '미등록')+'. '+
                         ('선택 발매판 수록곡: '+', '.join(track_list)+'.' if track_list else '수록곡은 아직 받지 못했습니다.')+
                         ' 공동 편집 자료이므로 공식 확인이 필요합니다.',
                       'track_status': item.get('track_status'), 'track_titles': track_list,
                       'artist': item['artist_name']}
            collected_at = item.get('collected_at')
            if provenance == 'json':
                collected_at = collected_at or payload.get('last_successful_fetch_at')
            row.update(kind=source, collected_at=collected_at, review_status='pending')
            if include_database:
                row['data_source'] = provenance
            documents.append(row)
    return sorted({d['id']:d for d in documents}.values(), key=lambda d:d['id'])


def make_index(documents):
    counts = [Counter(terms(d['title']+' '+d.get('artist', '')+' '+d['record'])) for d in documents]
    df = Counter(term for count in counts for term in count)
    idf = {term:math.log((1+len(counts))/(1+frequency))+1 for term,frequency in df.items()}
    indexed = []
    for document, count in zip(documents, counts):
        vector = {term:(1+math.log(frequency))*idf[term] for term,frequency in count.items()}
        length = math.sqrt(sum(v*v for v in vector.values())) or 1
        indexed.append({**document, 'vector':{term:round(v/length,8) for term,v in vector.items()}})
    fingerprint = hashlib.sha256(json.dumps(documents, ensure_ascii=False, sort_keys=True).encode()).hexdigest()
    return {'schema_version':1, 'method':'TF-IDF cosine word vectors; no semantic embeddings',
            'built_at':utc_now(), 'fingerprint':fingerprint, 'document_count':len(indexed),
            'source_counts':dict(Counter(d['kind'] for d in documents)), 'idf':idf,
            'aliases':ALIASES, 'stop_words':STOP, 'documents':indexed}


def build_index(path=INDEX, database=DATABASE):
    data = make_index(metadata_documents())
    if database is not None:
        database = Path(database)
        database.parent.mkdir(parents=True, exist_ok=True)
        with closing(sqlite3.connect(database, timeout=30)) as db, db:
            db.execute('CREATE TABLE IF NOT EXISTS knowledge(id TEXT PRIMARY KEY, body TEXT NOT NULL, vector TEXT NOT NULL)')
            db.execute('CREATE TABLE IF NOT EXISTS index_meta(id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL)')
            db.execute('DELETE FROM knowledge')
            for row in data['documents']:
                db.execute('INSERT INTO knowledge VALUES(?,?,?)', (row['id'], json.dumps({k:v for k,v in row.items() if k!='vector'},ensure_ascii=False), json.dumps(row['vector'])))
            db.execute('INSERT OR REPLACE INTO index_meta VALUES(1,?)',(json.dumps({k:v for k,v in data.items() if k!='documents'},ensure_ascii=False),))
    atomic_json(Path(path), data)
    return data


def load_index():
    for path in (INDEX, ROOT/'dist/data/bts_knowledge.json'):
        if path.exists():
            data = read_json(path)
            if isinstance(data.get('documents'), list) and isinstance(data.get('idf'), dict):
                return data
    return make_index([])


def retrieve(question, index=None, limit=5):
    index = load_index() if index is None else index
    kind = 'news' if re.search('뉴스|기사|\bnews\b', question, re.I) else 'video' if re.search('영상|비디오|\bvideos?\b',question,re.I) else 'music' if re.search('수록곡|앨범|발매|track|album',question,re.I) else None
    query = query_text(question)
    counter = Counter(terms(query))
    vector = {t:(1+math.log(n))*index['idf'][t] for t,n in counter.items() if t in index['idf']}
    size = math.sqrt(sum(v*v for v in vector.values())) or 1
    vector = {t:v/size for t,v in vector.items()}
    ranked = []
    for row in index['documents']:
        if kind and row['kind'] != kind:
            continue
        score = sum(v*row['vector'].get(t,0) for t,v in vector.items())
        if query and score <= 0:
            continue
        if not query and not kind:
            continue
        ranked.append((score,row))
    ranked.sort(key=lambda pair:(pair[1].get('date') or '', pair[1]['id']), reverse=True)
    ranked.sort(key=lambda pair:(pair[0], bool(pair[1].get('track_titles'))), reverse=True)
    return [{k:v for k,v in row.items() if k!='vector'} for _,row in ranked[:limit]]


def extract_answer(records):
    if not records:
        return '확인 불가: 저장한 자료에서 근거를 찾지 못했습니다.'
    return '저장한 자료를 그대로 정리한 결과입니다. 원문 확인이 필요합니다.\n\n'+'\n\n'.join(r['record']+' ['+r['id']+']' for r in records)
