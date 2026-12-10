import os
import secrets
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import PlainTextResponse
from fastapi.security import HTTPBasic
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool
from pydantic import BaseModel

from . import database
from .research_access import public_request
from .evidence import Evidence, load_evidence, project_url
from .ai_workbench import router as ai_router
from .research_api import router as research_router
from .news import served_archive
from .videos import served_videos
from .music import served_music
from .activities import served_activities
from .knowledge_api import router as knowledge_router
from .knowledge_api import CollectedQuestion, answer_from_evidence
from .search_catalog import SearchRecord, catalog, search_catalog, catalog_status
from .tae_website_data import load_website_records
from .team_research import router as team_research_router
from .impact_read_api import router as impact_read_router


ROOT = Path(__file__).resolve().parent.parent
@asynccontextmanager
async def lifespan(app: FastAPI):
    if project_url and not await run_in_threadpool(load_evidence, limit=1):
        raise RuntimeError("Supabase is connected, but bts_evidence has no rows.")
    yield


app = FastAPI(title="BTS TRIO API", version="0.1.0", lifespan=lifespan)


@app.middleware('http')
async def refresh_frontend_entrypoint(request: Request, call_next):
    response = await call_next(request)
    if request.method == 'GET' and request.url.path in {'/', '/index.html'}:
        response.headers['Cache-Control'] = 'no-store'
    return response


preview_password = os.environ.get("BTS_TRIO_PREVIEW_PASSWORD", "").strip()
if os.environ.get("BTS_TRIO_REQUIRE_PREVIEW_PASSWORD") == "1" and not preview_password:
    raise RuntimeError("Set BTS_TRIO_PREVIEW_PASSWORD before starting the hosted preview.")
if preview_password and not preview_password.isascii():
    raise RuntimeError("BTS_TRIO_PREVIEW_PASSWORD must use ASCII characters.")

if os.environ.get('BTS_TRIO_ENABLE_HOSTED_RESEARCH') == '1':
    if not preview_password or os.environ.get('BTS_TRIO_RESEARCH_BACKEND') != 'postgres' or not database.is_configured():
        raise RuntimeError('Hosted research requires a team password and shared PostgreSQL configuration.')
if os.environ.get('BTS_TRIO_PUBLIC_READ') == '1' and not preview_password:
    raise RuntimeError('Public reading requires a team password for protected operations.')

if preview_password:
    preview_auth = HTTPBasic(auto_error=False, realm="BTS TRIO Preview")

    @app.middleware("http")
    async def protect_preview(request: Request, call_next):
        if request.method == "GET" and request.url.path == "/api/health":
            return await call_next(request)

        try:
            credentials = await preview_auth(request)
        except HTTPException:
            credentials = None
        if credentials is None or not (
            secrets.compare_digest(credentials.username, "team")
            & secrets.compare_digest(credentials.password, preview_password)
        ):
            if public_request(request) and not request.headers.get('authorization'):
                response = await call_next(request)
                response.headers['Cache-Control'] = 'no-store'
                return response
            return PlainTextResponse(
                "BTS TRIO team preview. Sign in to continue.",
                status_code=401,
                headers={"WWW-Authenticate": 'Basic realm="BTS TRIO Preview"', "Cache-Control": "no-store"},
            )

        request.state.preview_authenticated = True
        response = await call_next(request)
        response.headers["Cache-Control"] = "private, no-store"
        return response


class SearchRequest(CollectedQuestion):
    pass


class SearchResult(BaseModel):
    model_config = {'extra': 'allow'}
    answer: str
    evidence: list[SearchRecord]


@app.post("/api/search", response_model=SearchResult)
def search(payload: SearchRequest, request: Request) -> SearchResult:
    question = payload.question.strip()
    if not question:
        raise HTTPException(status_code=422, detail="질문을 입력해 주세요.")
    payload = payload.model_copy(update={'question': question})
    found, index, metadata = search_catalog(question)
    result = answer_from_evidence(payload, request, index, found)
    return SearchResult(**(result | metadata))


@app.get('/api/search/catalog', response_model=list[SearchRecord])
def search_records():
    return catalog()[0]


@app.get('/api/search/catalog/status')
def search_catalog_status():
    return catalog_status()


@app.get('/api/search/evidence/{evidence_id}', response_model=SearchRecord)
def search_record(evidence_id: str):
    row = next((row for row in catalog()[0] if row['id'] == evidence_id), None)
    if row is None:
        raise HTTPException(404, detail='등록된 근거를 찾을 수 없습니다.')
    return row


@app.get("/api/evidence", response_model=list[Evidence])
def list_evidence() -> list[Evidence]:
    return load_evidence()


@app.get("/api/evidence/{evidence_id}", response_model=Evidence)
def get_evidence(evidence_id: str) -> Evidence:
    if not evidence_id.isascii() or not evidence_id.replace("-", "").isalnum() or len(evidence_id) > 36:
        raise HTTPException(status_code=404, detail="등록된 근거를 찾을 수 없습니다.")
    record = next(iter(load_evidence(id="eq." + evidence_id.upper())), None)
    if record is None:
        raise HTTPException(status_code=404, detail="등록된 근거를 찾을 수 없습니다.")
    return record


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "evidence_source": "supabase" if project_url else "local"}


@app.get("/api/db/status")
def database_status():
    # Behind the preview password on the hosted server; /api/health stays DB-free.
    return database.status()


@app.get('/api/articles')
def approved_articles():
    from .published_articles import articles
    return {'articles': articles()}


app.include_router(ai_router)
app.include_router(research_router)
app.include_router(knowledge_router)
app.include_router(team_research_router)
app.include_router(impact_read_router)


@app.get("/api/news")
def news_archive():
    try:
        return database.overlay(served_archive(), "articles", "news", "published_at")
    except (ValueError, OSError):
        raise HTTPException(status_code=503, detail="news_archive_unavailable") from None

@app.get("/api/videos")
def video_archive():
    try:
        return database.overlay(served_videos(), "videos", "video", "published_at")
    except (ValueError, OSError):
        raise HTTPException(status_code=503, detail="video_archive_unavailable") from None


@app.get("/api/music")
def music_archive():
    try:
        return database.overlay(served_music(), "albums", "music", "first_release_date")
    except (ValueError, OSError):
        raise HTTPException(status_code=503, detail="music_archive_unavailable") from None


@app.get('/api/activities')
def activity_archive():
    try:
        return served_activities()
    except (ValueError, OSError):
        raise HTTPException(status_code=503, detail='activity_archive_unavailable') from None


@app.get("/api/team-data")
def team_data(response: Response):
    try:
        records = load_website_records()
    except (ValueError, OSError):
        raise HTTPException(status_code=503, detail="team_data_unavailable") from None
    response.headers["Cache-Control"] = "no-store"
    return {"records": records}


if (ROOT / "dist").is_dir():
    app.mount("/", StaticFiles(directory=ROOT / "dist", html=True), name="frontend")
