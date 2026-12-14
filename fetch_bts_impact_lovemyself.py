"""Discover LOVE MYSELF news candidates. Local only; no official-source approval."""
import hashlib
import json
import os
import re
import tempfile
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.parse import urlencode, urlsplit, urlunsplit

import requests

OUTPUT = Path(__file__).resolve().parent / 'var' / 'impact_lovemyself_candidates.json'
QUERY = '(BTS OR 방탄소년단) ("LOVE MYSELF" OR 러브마이셀프 OR "러브 마이셀프" OR BTSLoveMyself OR OnMyMind)'
URL = 'https://news.google.com/rss/search?' + urlencode({'q': QUERY, 'hl': 'ko', 'gl': 'KR', 'ceid': 'KR:ko'})
ARTIST = re.compile(r'\bBTS\b|방탄소년단|Bangtan|BTSLoveMyself', re.I)
CAMPAIGN = re.compile(r'LOVE\s*MYSELF|러브\s*마이\s*셀프|OnMyMind|BTSLoveMyself', re.I)
EXCLUDE = re.compile(r'채용|\bcareers?\b|구인', re.I)


def fetch():
    with requests.get(URL, headers={'User-Agent': 'BTS-Trio-Research/1.0'}, timeout=(5, 20), stream=True, allow_redirects=False) as r:
        if r.status_code != 200:
            raise RuntimeError('http_' + str(r.status_code))
        data = bytearray()
        for chunk in r.iter_content(65536):
            data.extend(chunk)
            if len(data) > 2_000_000:
                raise ValueError('response_too_large')
        return bytes(data)


def parse(raw):
    if b'<!DOCTYPE' in raw.upper() or b'<!ENTITY' in raw.upper():
        raise ValueError('unsupported_xml')
    root = ET.fromstring(raw)
    if root.tag != 'rss' or root.find('channel') is None:
        raise ValueError('invalid_rss')
    rows = {}
    for item in root.findall('./channel/item'):
        title = (item.findtext('title') or '').strip()
        publisher = (item.findtext('source') or '').strip()
        link = urlsplit(item.findtext('link') or '')
        if not title or link.scheme != 'https' or link.netloc != 'news.google.com' or not link.path.startswith('/rss/articles/'):
            continue
        url = urlunsplit(('https', 'news.google.com', link.path, '', ''))
        if publisher and title.endswith(' - ' + publisher):
            title = title[:-(len(publisher)+3)]
        try:
            dt = parsedate_to_datetime(item.findtext('pubDate') or '')
            published = dt.astimezone(timezone.utc).isoformat(timespec='seconds') if dt.tzinfo else None
        except (ValueError, TypeError, OverflowError):
            published = None
        rows[url] = {'title': title, 'url': url, 'publisher': publisher, 'published_at': published,
                     'matched': bool(ARTIST.search(title) and CAMPAIGN.search(title) and not EXCLUDE.search(title))}
    if root.findall('./channel/item') and not rows:
        raise ValueError('no_valid_items')
    return list(rows.values())


def save(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = None
    try:
        with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', dir=path.parent, delete=False) as f:
            tmp = Path(f.name)
            json.dump(data, f, ensure_ascii=False, indent=2)
        os.replace(tmp, path)
    finally:
        if tmp and tmp.exists():
            tmp.unlink()


def collect(output=OUTPUT, fetcher=fetch):
    output = Path(output)
    old = json.loads(output.read_text(encoding='utf-8')) if output.exists() else {'history': [], 'candidates': []}
    known = {r['id']: r for r in old['candidates']}
    now = datetime.now(timezone.utc).isoformat(timespec='seconds')
    run = {'source': 'LOVE MYSELF', 'method': 'google_news_rss', 'direct_collection': 'policy_unconfirmed',
           'interval_hours_planned': 6, 'checked_at': now, 'status': 'error', 'count': None,
           'dated_count': None, 'matches': None, 'new_count': 0}
    try:
        rows = parse(fetcher())
        matches = [r for r in rows if r['matched']]
        for r in matches:
            rid = 'IMPACT-CAND-' + hashlib.sha256(r['url'].encode()).hexdigest()[:24]
            if rid not in known:
                known[rid] = {'id': rid, 'kind': 'impact', 'category': '사회적 영향력 후보',
                              'title': r['title'], 'url': r['url'], 'url_kind': 'google_news_link',
                              'source': r['publisher'], 'discovery_source': 'Google News RSS',
                              'original_source_url': None, 'published_at': r['published_at'],
                              'event_date': None, 'verified_on': None, 'collected_at': now,
                              'human_review': 'pending', 'source_verified': False}
                run['new_count'] += 1
        run.update(status='ok', count=len(rows), dated_count=sum(r['published_at'] is not None for r in rows), matches=len(matches))
    except Exception as e:
        run['error_type'] = type(e).__name__
        if isinstance(e, RuntimeError) and re.fullmatch(r'http_\d+', str(e)):
            run['error_code'] = str(e)
    run['total_count'] = len(known)
    save(output, {'latest': run, 'history': old['history'] + [run], 'candidates': list(known.values())})
    return run


if __name__ == '__main__':
    result = collect()
    print(json.dumps(result, ensure_ascii=False, indent=2))
    raise SystemExit(0 if result['status'] == 'ok' else 1)
