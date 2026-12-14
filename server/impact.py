"""Collect UN RSS metadata as unreviewed impact candidates, never publish it."""
import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.parse import urlsplit

import feedparser
from .news import atomic_json, clean_text, public_url, published_time

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'var' / 'impact_candidates.json'
SOURCES = {
    'UN Geneva': 'https://www.ungeneva.org/news-media/press-releases-list/rss.xml',
    'UN News': 'https://news.un.org/feed/subscribe/en/news/all/rss.xml',
}
KEYWORDS = re.compile(r'\bBTS\b|Bangtan|방탄소년단', re.I)


def fetch_feed(url):
    with urlopen(Request(url, headers={'User-Agent': 'BTS-Trio-Research/1.0'}), timeout=15) as response:
        if response.headers.get('Content-Encoding', '').lower() == 'gzip':
            import gzip
            with gzip.GzipFile(fileobj=response) as stream:
                data = stream.read(2_000_001)
        else:
            data = response.read(2_000_001)
    if len(data) > 2_000_000 or b'<!DOCTYPE' in data.upper() or b'<!ENTITY' in data.upper():
        raise ValueError('unsupported_feed')
    feed = feedparser.parse(data)
    if not feed.version or feed.bozo:
        raise ValueError('invalid_feed')
    return feed.entries


def collect(output=OUTPUT, fetcher=fetch_feed):
    output = Path(output)
    previous = json.loads(output.read_text(encoding='utf-8')) if output.exists() else {'candidates': []}
    known = {row['id']: row for row in previous['candidates']}
    states = {}
    now = datetime.now(timezone.utc).isoformat(timespec='seconds')
    new_count = 0
    for source, url in SOURCES.items():
        try:
            entries = fetcher(url)
            matches = 0
            for entry in entries:
                title = clean_text(entry.get('title'), 500)
                summary = clean_text(entry.get('summary'), 1000)
                link = public_url(entry.get('link'))
                if not title or not link or not KEYWORDS.search(title + ' ' + summary):
                    continue
                host = urlsplit(link).hostname or ''
                if urlsplit(link).scheme != 'https' or not (host == 'un.org' or host.endswith('.un.org')):
                    continue
                matches += 1
                rid = 'IMPACT-CAND-' + hashlib.sha256(link.encode()).hexdigest()[:24]
                if rid not in known:
                    known[rid] = {'id': rid, 'kind': 'impact', 'title': title,
                                  'category': '국제 활동 및 외교', 'source': source,
                                  'url': link, 'summary': summary[:280],
                                  'published_at': published_time(entry.get('published')),
                                  'event_date': None, 'verified_on': None,
                                  'collected_at': now, 'human_review': 'pending',
                                  'source_verified': False}
                    new_count += 1
            states[source] = {'status': 'ok', 'count': len(entries), 'matches': matches}
        except Exception as error:
            states[source] = {'status': 'error', 'error_type': type(error).__name__}
    successful = sum(state['status'] == 'ok' for state in states.values())
    result = {'status': 'ok' if successful == len(SOURCES) else 'partial' if successful else 'error',
              'checked_at': now, 'sources': states, 'new_count': new_count,
              'total_count': len(known), 'candidates': list(known.values())}
    # UN_HISTORY_V1
    # Preserve the last legacy snapshot once; older overwritten runs cannot be recovered.
    history = list(previous.get('history', []))
    if previous.get('checked_at') and not any(
            h.get('checked_at') == previous['checked_at'] for h in history):
        history.append({k: v for k, v in previous.items()
                        if k not in ('candidates', 'history', 'latest')})
    run = {k: v for k, v in result.items() if k != 'candidates'}
    run.update(source='UN', method='rss', interval_hours_planned=1)
    history.append(run)
    result['latest'] = run
    result['history'] = history
    atomic_json(output, result)
    return result
