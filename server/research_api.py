"""Local-only research API for team integration; no public publishing."""

from typing import Literal
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, StrictStr, StrictInt, StrictFloat
from .research_core import ROOT, ResearchStore, digest
from .research_access import review_request
import os
import logging
from .news import served_archive
from .news_review import news_record
from . import database


def local_request(request: Request):
    if not request.client or request.client.host not in {"127.0.0.1", "::1", "testclient"}:
        raise HTTPException(403, detail="local_only")
    origin = request.headers.get("origin")
    if origin and origin.rstrip("/") != str(request.base_url).rstrip("/"):
        raise HTTPException(403, detail="same_origin_required")


router = APIRouter(dependencies=[])


@router.get("/research-workbench", include_in_schema=False)
def page():
    return FileResponse(ROOT / "public/heum-research.html", headers={"Cache-Control": "no-store"})


class Question(BaseModel):
    question: str = Field(min_length=1, max_length=1000)


class Claim(BaseModel):
    record_id: str = Field(max_length=80)
    field: str = Field(max_length=80)
    expected: StrictStr | StrictInt | StrictFloat


class DraftInput(BaseModel):
    evidence_ids: list[str] = Field(min_length=1, max_length=8)


class ReviewInput(BaseModel):
    entity_type: Literal["record", "draft"]
    entity_id: str = Field(max_length=80)
    decision: Literal["approved", "rejected", "correction_requested"]
    reviewer: str = Field(min_length=1, max_length=80)
    note: str = Field(min_length=1, max_length=2000)
    source_url: str = Field(default="", max_length=2000)
    source_quote: str = Field(default="", max_length=4000)
    expected_hash: str | None = Field(default=None, min_length=64, max_length=64)


def store_instance():
    try:
        return ResearchStore()
    except Exception as error:
        logging.getLogger(__name__).warning('Review storage unavailable (%s)', type(error).__name__)
        raise HTTPException(503, detail='review_storage_unavailable') from None


def respond(action):
    try:
        return action()
    except RuntimeError:
        raise HTTPException(503, detail='review_storage_unavailable') from None
    except KeyError:
        raise HTTPException(404, detail="record_not_found") from None
    except ValueError as error:
        raise HTTPException(422, detail=str(error)) from None


@router.get("/api/research/status")
def status(request: Request):
    review_request(request, local_request)
    return store_instance().status()


@router.post("/api/research/sync")
def sync(request: Request):
    review_request(request, local_request)
    store = store_instance()
    imported = respond(store.bootstrap)
    candidates = store.detect()
    return {"import": imported, "candidates": candidates, "status": store.status()}


@router.post("/api/research/search")
def search(payload: Question, request: Request):
    review_request(request, local_request)
    if not payload.question.strip():
        raise HTTPException(422, detail="question_required")
    rows = store_instance().search(payload.question)
    return {"records": rows, "record_hashes": {row['id']: digest(row) for row in rows},
            "method": "BM25_and_entity_filter", "source_scope": "saved_snapshot"}


@router.get("/api/research/records/{record_id}")
def record(record_id: str, request: Request):
    review_request(request, local_request)
    store = store_instance()
    row = respond(lambda: store.get("record", record_id))
    return {"record": row, "entity_hash": digest(row), "review": store.latest_review("record", record_id)}


@router.get("/api/research/candidates")
def candidates(request: Request):
    review_request(request, local_request)
    return {"candidates": store_instance().list("candidate")}


@router.post("/api/research/verify")
def verify(payload: Claim, request: Request):
    review_request(request, local_request)
    return respond(lambda: store_instance().verify(payload.record_id, payload.field, payload.expected))


@router.post("/api/research/drafts")
def draft(payload: DraftInput, request: Request):
    review_request(request, local_request)
    return respond(lambda: store_instance().make_draft(payload.evidence_ids))


def saved_news_archive():
    """Use the same DB overlay and JSON fallback as the public news feed."""
    return database.overlay(served_archive(), "articles", "news", "published_at")


@router.get("/api/research/news")
def saved_news(request: Request):
    review_request(request, local_request)
    try:
        archive = saved_news_archive()
        rows = [news_record(row) for row in archive.get("articles", [])]
    except (ValueError, OSError, TypeError):
        raise HTTPException(503, detail="����� ��� ����� ���� ���߽��ϴ�.") from None
    return {"records": rows, "last_updated": archive.get("last_updated"),
            "scope": "saved_news_metadata_not_verified_article_content"}


@router.post("/api/research/news/{news_id}/draft")
def news_draft(news_id: str, request: Request):
    review_request(request, local_request)
    try:
        archive = saved_news_archive()
        article = next((r for r in archive.get("articles", []) if r.get("id") == news_id), None)
        if article is None:
            raise HTTPException(404, detail="����� ��� ��ȣ�� ã�� ���߽��ϴ�.")
        record = news_record(article)
    except (ValueError, OSError, TypeError):
        raise HTTPException(503, detail="����� ��� �ڷḦ Ȯ������ ���߽��ϴ�.") from None
    store = store_instance()
    store.import_records([record], {"type": "selected_news_metadata", "provider": "google_news_rss"})
    draft = store.make_draft([record["id"]])
    return store.draft_review_packet(draft["id"])


@router.get("/api/research/drafts/{draft_id}/review")
def draft_review(draft_id: str, request: Request):
    review_request(request, local_request)
    return respond(lambda: store_instance().draft_review_packet(draft_id))


@router.get("/api/research/drafts/{draft_id}/export")
def export(draft_id: str, request: Request):
    review_request(request, local_request)
    return respond(lambda: store_instance().export_draft(draft_id))


@router.post("/api/research/reviews")
def review(payload: ReviewInput, request: Request):
    review_request(request, local_request)
    if os.environ.get('BTS_TRIO_ENABLE_HOSTED_RESEARCH') == '1' and payload.expected_hash is None:
        raise HTTPException(422, detail='reload_entity_before_review')
    return respond(lambda: store_instance().review(payload.entity_type, payload.entity_id, payload.decision,
                    payload.reviewer, payload.note, payload.source_url, payload.source_quote, payload.expected_hash))


@router.get("/api/research/audit")
def audit(request: Request):
    review_request(request, local_request)
    return {"events": store_instance().audit_log()}


class DraftEdit(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    text: str = Field(min_length=1, max_length=20000)
    editor: str = Field(min_length=1, max_length=80)
    note: str = Field(min_length=1, max_length=2000)
    expected_hash: str = Field(min_length=64, max_length=64)


@router.post('/api/research/drafts/{draft_id}/edit')
def edit_draft(draft_id: str, payload: DraftEdit, request: Request):
    review_request(request, local_request)
    return respond(lambda: store_instance().edit_draft(draft_id, payload.title, payload.text,
                    payload.editor, payload.note, payload.expected_hash))


@router.get('/api/research-published')
def published():
    return respond(lambda: {'articles': store_instance().public_approved(),
        'notice': '������ �ʾ� ��� ����� ������ �ֽź��� ǥ���մϴ�. �ڵ� ��� ������ �ƴմϴ�.'})


@router.get('/approved-research', include_in_schema=False)
def published_page():
    return FileResponse(ROOT / 'public/research-published.html', headers={'Cache-Control': 'no-store'})

