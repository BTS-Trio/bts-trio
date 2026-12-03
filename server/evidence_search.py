"""Offline BM25 retrieval with explicit title/alias filtering; no embeddings."""

import json
import math
import re
import unicodedata
from collections import Counter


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
