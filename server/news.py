"""Collect news metadata, never full articles or automatic fact-check approvals."""

import hashlib
import html
import json
import os
import re
import tempfile
import time
import unicodedata
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

ROOT = Path(__file__).resolve().parent.parent
ARCHIVE = ROOT / "public/data/bts_news.json"
CATALOG = ROOT / "public/data/bts_song_catalog.json"
MAX_BYTES = 2_000_000
RETENTION = 250


def utc_now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


class PlainText(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []
        self.hidden = 0

    def handle_starttag(self, tag, attrs):
        if tag in {"script", "style"}:
            self.hidden += 1

    def handle_endtag(self, tag):
        if tag in {"script", "style"}:
            self.hidden = max(0, self.hidden-1)

    def handle_data(self, text):
        if not self.hidden:
            self.parts.append(text)


def clean_text(value, limit=300):
    parser = PlainText()
    parser.feed(html.unescape(str(value or "")))
    return re.sub(r"\s+", " ", "".join(parser.parts)).strip()[:limit]


def public_url(value):
    try:
        parts = urlsplit(str(value or ""))
        if parts.scheme not in {"https", "http"} or not parts.hostname or parts.username or parts.password:
            return None
        _ = parts.port
        query = [(k, v) for k, v in parse_qsl(parts.query, keep_blank_values=True)
                 if not k.casefold().startswith("utm_") and k.casefold() not in {"fbclid", "gclid"}]
        return urlunsplit((parts.scheme.lower(), parts.netloc.lower(), parts.path or "/", urlencode(query), ""))
    except ValueError:
        return None


def published_time(value):
    try:
        try:
            date = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            date = parsedate_to_datetime(value)
        if date.tzinfo is None:
            return None
        return date.astimezone(timezone.utc).isoformat(timespec="seconds")
    except (ValueError, TypeError, AttributeError, OverflowError):
        return None


def article(source, title, summary, url, published, publisher="", collected_at=None):
    title, url, date = clean_text(title), public_url(url), published_time(published)
    if not title or not url or not date:
        return None
    return {"id": "NEWS-"+hashlib.sha256(url.encode()).hexdigest()[:20],
            "title": title, "summary": clean_text(summary, 280), "url": url,
            "publisher": clean_text(publisher) or urlsplit(url).hostname,
            "published_at": date, "collected_at": collected_at or utc_now(),
            "source_type": source, "sources": [source], "category": "보도·기사",
            "review_status": "unreviewed", "source_verified": False,
            "date_note": "provider_publication_time_not_independently_verified"}


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        # Never forward provider credentials to a redirect destination.
        return None


def request_bytes(url, headers=None):
    request = Request(url, headers={"User-Agent": "BTS-Trio-Research/1.0", **(headers or {})})
    for attempt in range(2):
        try:
            with build_opener(NoRedirect()).open(request, timeout=15) as response:
                data = response.read(MAX_BYTES+1)
                if len(data) > MAX_BYTES:
                    raise ValueError("response_too_large")
                return data
        except HTTPError as error:
            status = error.code
            error.close()
            if attempt == 0 and (status == 429 or status >= 500):
                time.sleep(1)
                continue
            raise RuntimeError("http_"+str(status)) from None
        except (URLError, TimeoutError, OSError):
            if attempt == 0:
                time.sleep(1)
                continue
            raise RuntimeError("network_error") from None


def fetch_naver_news(query="방탄소년단", limit=20, requester=request_bytes):
    key, secret = os.getenv("NAVER_CLIENT_ID", ""), os.getenv("NAVER_CLIENT_SECRET", "")
    if not key or not secret:
        return [], {"status": "not_configured", "count": 0}
    url = "https://openapi.naver.com/v1/search/news.json?"+urlencode({"query": query, "display": limit, "sort": "date"})
    payload = json.loads(requester(url, {"X-Naver-Client-Id": key, "X-Naver-Client-Secret": secret}))
    if not isinstance(payload.get("items"), list):
        raise ValueError("invalid_naver_response")
    rows = []
    for item in payload["items"][:limit]:
        row = article("KR_NEWS", item.get("title"), item.get("description"),
                      item.get("originallink") or item.get("link"), item.get("pubDate"))
        if row:
            rows.append(row)
    return rows, {"status": "ok", "count": len(rows), "query": query}


def fetch_google_rss(query="BTS (Bangtan OR music OR K-pop)", limit=20, requester=request_bytes):
    url = "https://news.google.com/rss/search?"+urlencode({"q": query, "hl": "en-US", "gl": "US", "ceid": "US:en"})
    raw = requester(url)
    if b"<!DOCTYPE" in raw.upper() or b"<!ENTITY" in raw.upper():
        raise ValueError("unsupported_xml")
    root = ET.fromstring(raw)
    if root.tag != "rss" or root.find("channel") is None:
        raise ValueError("invalid_rss_response")
    rows = []
    for item in root.findall("./channel/item")[:limit]:
        title = item.findtext("title", "")
        publisher = item.findtext("source", "")
        if not publisher and " - " in title:
            title, publisher = title.rsplit(" - ", 1)
        elif publisher and title.endswith(" - "+publisher):
            title = title[:-(len(publisher)+3)]
        description = clean_text(item.findtext("description", ""), 280)
        if description.casefold() in {(clean_text(title)+" "+clean_text(publisher)).casefold(), clean_text(title).casefold()}:
            description = ""
        row = article("GLOBAL_RSS", title, description, item.findtext("link"), item.findtext("pubDate"), publisher)
        if row:
            media = item.find("{http://search.yahoo.com/mrss/}thumbnail")
            if media is None:
                media = item.find("{http://search.yahoo.com/mrss/}content")
            enclosure = item.find("enclosure")
            image_url = public_url(media.get("url")) if media is not None else None
            if not image_url and enclosure is not None and enclosure.get("type", "").startswith("image/"):
                image_url = public_url(enclosure.get("url"))
            if image_url:
                row["image_url"] = image_url
            # Google RSS is a discovery link, not a verified original publisher URL.
            row["url_kind"] = "google_news_link"
            rows.append(row)
    return rows, {"status": "ok", "count": len(rows), "query": query}


def deduplicate(rows):
    result, urls, titles = [], {}, {}
    for row in rows:
        if not isinstance(row, dict):
            continue
        url = public_url(row.get("url"))
        date = published_time(row.get("published_at"))
        title = clean_text(row.get("title"))
        if not url or not date or not title:
            continue
        key = (unicodedata.normalize("NFKC", title).casefold(), date[:10])
        old = urls.get(url) or titles.get(key)
        if old is not None:
            old["sources"] = sorted(set(old.get("sources", [])) | set(row.get("sources", [row.get("source_type", "")])) )
            continue
        row = {**row, "url": url, "published_at": date, "review_status": "unreviewed", "source_verified": False}
        result.append(row)
        urls[url] = row
        titles[key] = row
    return sorted(result, key=lambda r: r["published_at"], reverse=True)[:RETENTION]


def read_json(path, default=None):
    if not path.exists():
        return default if default is not None else {}
    value = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(value, dict):
        raise ValueError("invalid_saved_archive")
    return value


def atomic_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, suffix=".tmp", delete=False) as stream:
            temporary = Path(stream.name)
            json.dump(value, stream, ensure_ascii=False, indent=2, allow_nan=False)
            stream.write("\n")
        os.replace(temporary, path)
    finally:
        if temporary and temporary.exists():
            temporary.unlink()


def build_song_catalog(snapshot_path=None, output=CATALOG):
    snapshot_path = snapshot_path or ROOT / "data/team/tae_standard_20261203.json"
    snapshot = read_json(snapshot_path)
    songs = [{"id": r["프로젝트 ID"], "song_id": r.get("곡 ID"), "title": r["표준 제목"],
              "release_date": r.get("원본 날짜"), "date_precision": r.get("날짜 정밀도"),
              "source_url": public_url(r.get("source_url")), "human_review": "pending"}
             for r in snapshot["records"] if r.get("자료 구분") == "곡 목록"]
    payload = {"songs": songs, "count": len(songs), "distinct_titles": len({s["title"] for s in songs}),
               "source_snapshot": snapshot_path.name, "source_sha256": hashlib.sha256(snapshot_path.read_bytes()).hexdigest(),
               "source_scope": "team_discography_list_not_independently_verified", "complete_discography_verified": False}
    atomic_json(output, payload)
    return payload


def build_news_archive(path=ARCHIVE, limit=20, song=None, requester=request_bytes):
    if not 1 <= limit <= 100:
        raise ValueError("limit_must_be_1_to_100")
    previous = read_json(path)
    collected, source_states = [], {}
    queries = {"KR_NEWS": "방탄소년단"+(" "+song if song else ""),
               "GLOBAL_RSS": ('BTS "'+song+'"') if song else "BTS (Bangtan OR music OR K-pop)"}
    for source, fetcher in [("KR_NEWS", fetch_naver_news), ("GLOBAL_RSS", fetch_google_rss)]:
        try:
            rows, source_states[source] = fetcher(queries[source], limit, requester)
            collected.extend(rows)
        except (RuntimeError, ValueError, ET.ParseError, TypeError, KeyError):
            # Exception strings may contain URLs or credentials; never persist them.
            source_states[source] = {"status": "error", "count": 0, "error": "collection_failed"}
    successful = sum(s["status"] == "ok" for s in source_states.values())
    rows = deduplicate(collected + previous.get("articles", []))
    attempted_at = utc_now()
    catalog_path = CATALOG if CATALOG.exists() else ROOT / "dist/data/bts_song_catalog.json"
    catalog = read_json(catalog_path)
    payload = {"schema_version": 1, "status": "ok" if successful == 2 else "partial" if successful else "error",
               "last_attempt_at": attempted_at,
               "last_successful_fetch_at": attempted_at if successful else previous.get("last_successful_fetch_at"),
               "last_updated": attempted_at if collected else previous.get("last_updated"),
               "total_count": len(rows), "fetched_count": len(collected), "retention_limit": RETENTION,
               "sources": source_states, "articles": rows,
               "collection_scope": "artist_news_not_complete_per_song_collection",
               "song_query": song, "catalog_song_count": len(catalog.get("songs", [])),
               "complete_discography_verified": False, "human_review": "pending"}
    atomic_json(path, payload)
    return payload


def served_archive():
    path = ARCHIVE if ARCHIVE.exists() else ROOT / "dist/data/bts_news.json"
    return read_json(path, {"schema_version": 1, "status": "not_collected", "articles": [], "total_count": 0,
                            "sources": {}, "last_successful_fetch_at": None, "human_review": "pending"})
