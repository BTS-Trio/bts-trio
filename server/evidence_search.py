"""Offline BM25 retrieval with explicit title/alias filtering; no embeddings."""

import json
import math
import re
import unicodedata
from collections import Counter
from datetime import datetime, timedelta, timezone


ALIASES = [('버터', 'butter'), ('다이너마이트', 'dynamite'), ('그래미', 'grammy'),
           ('가오슝', 'kaohsiung'), ('베를린', 'berlin'), ('밀라노', 'milan', 'milano'),
           ('투어', 'tour'), ('팝업', 'popup', 'pop-up')]
KIND_TERMS = {'grammy': '그래미 grammy 주요 성과 수상 후보',
              'popup': '팝업 popup pop-up 행사 일정',
              'tour': '투어 tour 공연 콘서트 concert 일정',
              'track': '곡 음악 노래 발매', 'music': '앨범 음악 노래 발매 수록곡',
              'chart': '차트 빌보드 billboard 주요 성과 순위',
              'news': '보도 기사 뉴스', 'video': '활동 콘텐츠 영상 비디오',
              'content': '활동 콘텐츠 조사', 'source': '출처 목록'}
IGNORED = set('bts 방탄 방탄소년단 알려줘 알려주세요 보여줘 보여주세요 찾아줘 관련 자료 기록 공식 정보 언제 뭐야 무엇 어떤 있나요 있어 궁금해 해주세요 대해 대한 좀 다음 예정 앞으로 최근 최신'.split())


def filter_records(rows, question):
    """One registered-evidence policy used by both home and search APIs.

    Every meaningful query term must occur; a familiar title alone must not
    turn an unsupported question (e.g. lyrics) into an unrelated answer.
    """
    query = normalize(question)
    unique = {row['id']: row for row in rows if row.get('id') and not row.get('is_demo')}
    rows = list(unique.values())
    if not query or re.fullmatch(r'(?:bts|방탄소년단|전체)(?:\s*자료)?[?？.! ]*', query):
        selected = rows
    else:
        terms = [re.sub(r'(?:했나요|하나요|인가요|인가|나요|은|는|을|를|의)$', '', word)
                 for word in re.findall(r'[^\W_]+(?:-[^\W_]+)*', query)]
        terms = [word for word in terms if word and word not in IGNORED]
        if not terms:
            return []
        def matches(row):
            text = normalize(' '.join(str(row.get(key) or '') for key in
                             ('id', 'title', 'category', 'record', 'source', 'event_date')))
            text += ' ' + ' '.join(row.get('aliases', [])) + ' ' + KIND_TERMS.get(row.get('kind'), '')
            for group in ALIASES:
                if any(named_in(text, alias) for alias in group):
                    text += ' ' + ' '.join(group)
            return all(named_in(text, term) if re.search('[a-z0-9]', term)
                       else term in text for term in terms)
        selected = [row for row in rows if matches(row)]
    if re.search('다음|예정|앞으로', query):
        today = datetime.now(timezone(timedelta(hours=9))).date().isoformat()
        selected = [row for row in selected if row.get('event_date') and row['event_date'] >= today]
    return sorted(selected, key=lambda row: row['id'])


def normalize(value):
    return unicodedata.normalize("NFKC", str(value)).casefold().strip()


def tokens(value):
    result = []
    for word in re.findall(r"[a-z0-9]+(?:-[a-z0-9]+)*|[가-힣]+", normalize(value)):
        result.append(word)
        if re.fullmatch(r"[가-힣]+", word) and len(word) > 2:
            result.extend(word[i:i+2] for i in range(len(word)-1))
    return result


def named_in(query, alias):
    alias = normalize(alias)
    if len(alias) < 2:
        return False
    if re.search(r"[a-z0-9]", alias):
        return re.search(r"(?<![a-z0-9])"+re.escape(alias)+r"(?![a-z0-9])", query) is not None
    return alias in query


def search_records(rows, question, limit=8):
    query = normalize(question)
    mentioned = [r for r in rows if any(named_in(query, a) for a in
                 r.get("aliases", [])+[r.get("title", ""), r["id"]])]
    candidates = mentioned or rows
    documents = [Counter(tokens(json.dumps(r, ensure_ascii=False))) for r in candidates]
    terms = set(tokens(question))
    if not terms or not documents:
        return []
    average = sum(sum(d.values()) for d in documents)/len(documents) or 1
    ranked = []
    for row, doc in zip(candidates, documents):
        length = sum(doc.values())
        score = 0.0
        for term in terms:
            frequency = doc[term]
            if not frequency:
                continue
            df = sum(term in other for other in documents)
            idf = math.log(1+(len(documents)-df+0.5)/(df+0.5))
            score += idf*frequency*2.2/(frequency+1.2*(0.25+0.75*length/average))
        if score:
            ranked.append((score, row))
    ranked.sort(key=lambda x: (-x[0], x[1]["id"]))
    return [dict(row) for _, row in ranked[:limit]]
