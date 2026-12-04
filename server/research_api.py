"""Local-only research API for team integration; no public publishing."""

from typing import Literal
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, StrictStr, StrictInt, StrictFloat
from .research_core import ROOT, ResearchStore
from .news import served_archive
from .news_review import news_record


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


def respond(action):
    try:
        return action()
    except KeyError:
        raise HTTPException(404, detail="record_not_found") from None
    except ValueError as error:
        raise HTTPException(422, detail=str(error)) from None


@router.get("/api/research/status")
def status(request: Request):
    local_request(request)
    return ResearchStore().status()


@router.post("/api/research/sync")
def sync(request: Request):
    local_request(request)
    store = ResearchStore()
    imported = respond(store.bootstrap)
    candidates = store.detect()
    return {"import": imported, "candidates": candidates, "status": store.status()}


@router.post("/api/research/search")
def search(payload: Question, request: Request):
    local_request(request)
    if not payload.question.strip():
        raise HTTPException(422, detail="question_required")
    return {"records": ResearchStore().search(payload.question), "method": "BM25_and_entity_filter", "source_scope": "saved_snapshot"}


@router.get("/api/research/records/{record_id}")
def record(record_id: str, request: Request):
    local_request(request)
    store = ResearchStore()
    return {"record": respond(lambda: store.get("record", record_id)), "review": store.latest_review("record", record_id)}


@router.get("/api/research/candidates")
def candidates(request: Request):
    local_request(request)
    return {"candidates": ResearchStore().list("candidate")}


@router.post("/api/research/verify")
def verify(payload: Claim, request: Request):
    local_request(request)
    return respond(lambda: ResearchStore().verify(payload.record_id, payload.field, payload.expected))


@router.post("/api/research/drafts")
def draft(payload: DraftInput, request: Request):
    local_request(request)
    return respond(lambda: ResearchStore().make_draft(payload.evidence_ids))


@router.get("/api/research/news")
def saved_news(request: Request):
    local_request(request)
    try:
        archive = served_archive()
        rows = [news_record(row) for row in archive.get("articles", [])]
    except (ValueError, OSError, TypeError):
        raise HTTPException(503, detail="저장된 기사 목록을 읽지 못했습니다.") from None
    return {"records": rows, "last_updated": archive.get("last_updated"),
            "scope": "saved_news_metadata_not_verified_article_content"}


@router.post("/api/research/news/{news_id}/draft")
def news_draft(news_id: str, request: Request):
    local_request(request)
    try:
        archive = served_archive()
        article = next((r for r in archive.get("articles", []) if r.get("id") == news_id), None)
        if article is None:
            raise HTTPException(404, detail="저장된 기사 번호를 찾지 못했습니다.")
        record = news_record(article)
    except (ValueError, OSError, TypeError):
        raise HTTPException(503, detail="저장된 기사 자료를 확인하지 못했습니다.") from None
    store = ResearchStore()
    store.import_records([record], {"type": "selected_news_metadata", "provider": "google_news_rss"})
    draft = store.make_draft([record["id"]])
    return store.draft_review_packet(draft["id"])


@router.get("/api/research/drafts/{draft_id}/review")
def draft_review(draft_id: str, request: Request):
    local_request(request)
    return respond(lambda: ResearchStore().draft_review_packet(draft_id))


@router.get("/api/research/drafts/{draft_id}/export")
def export(draft_id: str, request: Request):
    local_request(request)
    return respond(lambda: ResearchStore().export_draft(draft_id))


@router.post("/api/research/reviews")
def review(payload: ReviewInput, request: Request):
    local_request(request)
    return respond(lambda: ResearchStore().review(payload.entity_type, payload.entity_id, payload.decision,
                    payload.reviewer, payload.note, payload.source_url, payload.source_quote))


@router.get("/api/research/audit")
def audit(request: Request):
    local_request(request)
    return {"events": ResearchStore().audit_log()}
