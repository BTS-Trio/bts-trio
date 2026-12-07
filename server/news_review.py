"""Move selected saved news metadata into the local human-review workflow."""

from .news import clean_text, published_time
from .research_core import safe_url


def news_record(article):
    identifier = article.get("id", "")
    title = clean_text(article.get("title", ""))
    publisher = clean_text(article.get("publisher", ""))
    published = published_time(article.get("published_at", ""))
    if (not isinstance(identifier, str) or not identifier.startswith("NEWS-")
            or len(identifier) > 80 or not title or not publisher or not published):
        raise ValueError("기사의 번호·제목·매체·게시일을 확인할 수 없습니다.")
    url = safe_url(article.get("url", ""))
    return {"id": identifier, "title": title, "kind": "news", "source": publisher,
            "url": url, "published_at": published, "aliases": [],
            "metric_scope": "news_metadata", "source_status": "사람의 원문 확인 전",
            "record": f"수집 기사 제목: {title} / 매체: {publisher} / 게시일: {published}",
            "review_status": "pending", "source_verified": False,
            "date_note": "게시일은 사건이 일어난 날짜와 다를 수 있습니다."}
