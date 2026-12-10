"""One-shot UNICEF metadata test. No DB writes or automatic publication."""
import hashlib
import json
import os
import re
import tempfile
from datetime import date, datetime, timezone
from pathlib import Path
from urllib.parse import urljoin, urlsplit, urlunsplit
from urllib.robotparser import RobotFileParser

import requests
from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parent
OUTPUT = ROOT / 'var' / 'impact_unicef_candidates.json'
URL = 'https://www.unicef.org/media/press-releases'
AGENT = 'BTS-Trio-Research/1.0'
KEYWORDS = re.compile(r'\bBTS\b|Bangtan|방탄소년단|\bLOVE MYSELF\b|\bOnMyMind\b', re.I)
MONTHS = 'January February March April May June July August September October November December'.split()
DATE = re.compile(r'\b(\d{1,2})\s+(' + '|'.join(MONTHS) + r')\s+(\d{4})\b', re.I)


def fetch(url):
    with requests.get(url, headers={'User-Agent': AGENT}, timeout=(5, 20), allow_redirects=False, stream=True) as r:
        if r.status_code != 200:
            raise RuntimeError('http_' + str(r.status_code))
        data = bytearray()
        for chunk in r.iter_content(65536):
            data.extend(chunk)
            if len(data) > 2_000_000:
                raise ValueError('response_too_large')
        return bytes(data)


def fetch_listing():
    robots = RobotFileParser()
    robots.parse(fetch('https://www.unicef.org/robots.txt').decode('utf-8-sig').splitlines())
    if not robots.can_fetch(AGENT, URL):
        raise RuntimeError('robots_disallowed')
    return fetch(URL)


def parse_cards(raw):
    soup = BeautifulSoup(raw, 'html.parser')
    rows = {}
    for card in soup.select('.list-content'):
        heading = card.select_one('h3.list-short-title')
        if heading is None:
            continue
        a = heading.select_one('a[href]')
        if a is None:
            continue
        title = a.get_text(' ', strip=True)
        link = urlsplit(urljoin(URL, a['href']))
        if link.scheme != 'https' or link.netloc.lower() != 'www.unicef.org' or not link.path.startswith('/press-releases/'):
            continue
        url = urlunsplit(('https', 'www.unicef.org', link.path.rstrip('/'), '', ''))
        # Only use date text before the headline, not dates mentioned in the story.
        prefix = []
        for node in card.descendants:
            if node is heading:
                break
            if isinstance(node, str):
                prefix.append(str(node))
        dates = set()
        for day, month, year in DATE.findall(' '.join(prefix)):
            try:
                dates.add(date(int(year), [m.lower() for m in MONTHS].index(month.lower()) + 1, int(day)).isoformat())
            except ValueError:
                pass
        published = next(iter(dates)) if len(dates) == 1 else None
        if title:
            rows[url] = {'title': title, 'url': url, 'published_at': published,
                         'matched': bool(KEYWORDS.search(card.get_text(' ', strip=True)))}
    if not rows:
        raise ValueError('no_expected_cards')
    return list(rows.values())


def atomic_save(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = None
    try:
        with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', dir=path.parent, delete=False) as f:
            temp = Path(f.name)
            json.dump(data, f, ensure_ascii=False, indent=2)
        os.replace(temp, path)
    finally:
        if temp and temp.exists():
            temp.unlink()


def collect(output=OUTPUT, fetcher=fetch_listing):
    output = Path(output)
    old = json.loads(output.read_text(encoding='utf-8')) if output.exists() else {'candidates': [], 'history': []}
    known = {r['id']: r for r in old['candidates']}
    now = datetime.now(timezone.utc).isoformat(timespec='seconds')
    run = {'source': 'UNICEF', 'method': 'web', 'interval_hours_planned': 6, 'checked_at': now,
           'status': 'error', 'count': None, 'dated_count': None, 'matches': None, 'new_count': 0}
    try:
        rows = parse_cards(fetcher())
        matches = [r for r in rows if r['matched']]
        for r in matches:
            rid = 'IMPACT-CAND-' + hashlib.sha256(r['url'].encode()).hexdigest()[:24]
            if rid not in known:
                known[rid] = {'id': rid, 'kind': 'impact', 'title': r['title'], 'url': r['url'],
                              'source': 'UNICEF', 'category': '사회적 영향력', 'published_at': r['published_at'],
                              'event_date': None, 'verified_on': None, 'collected_at': now,
                              'human_review': 'pending', 'source_verified': False}
                run['new_count'] += 1
        run.update(status='ok', count=len(rows), dated_count=sum(r['published_at'] is not None for r in rows), matches=len(matches))
    except Exception as e:
        run['error_type'] = type(e).__name__
        if isinstance(e, RuntimeError) and re.fullmatch(r'http_\d+|robots_disallowed', str(e)):
            run['error_code'] = str(e)
    run['total_count'] = len(known)
    atomic_save(output, {'latest': run, 'history': old['history'] + [run], 'candidates': list(known.values())})
    return run


if __name__ == '__main__':
    result = collect()
    print(json.dumps(result, ensure_ascii=False, indent=2))
    raise SystemExit(0 if result['status'] == 'ok' else 1)
