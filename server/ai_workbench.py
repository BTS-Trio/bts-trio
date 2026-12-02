"""Local AI workbench routes; live requests require explicit server configuration."""

import os
from pathlib import Path
from threading import BoundedSemaphore
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from experiments.heum_agent.lab import run_question


router = APIRouter()
ROOT = Path(__file__).resolve().parent.parent
active_run = BoundedSemaphore(1)


class AIRunRequest(BaseModel):
    question: str = Field(min_length=1, max_length=1000)
    mode: Literal["demo", "agent", "llm"] = "demo"


@router.get("/ai-workbench", include_in_schema=False)
def workbench():
    return FileResponse(ROOT / "public" / "heum-ai.html", headers={"Cache-Control": "no-store"})


@router.get("/api/ai/config")
def configuration():
    return {
        "live_enabled": os.environ.get("BTS_TRIO_ENABLE_AI") == "1",
        "key_configured": bool(os.environ.get("OPENAI_API_KEY")),
        "model_configured": bool(os.environ.get("OPENAI_MODEL")),
        "data_scope": "repository_snapshot",
    }


@router.post("/api/ai/run")
def run(payload: AIRunRequest, request: Request):
    # Local use only until team authentication and budgets are implemented.
    if not request.client or request.client.host not in {"127.0.0.1", "::1", "testclient"}:
        raise HTTPException(403, detail="local_only")
    origin = request.headers.get("origin")
    if origin and origin.rstrip("/") != str(request.base_url).rstrip("/"):
        raise HTTPException(403, detail="same_origin_required")
    if not payload.question.strip():
        raise HTTPException(422, detail="question_required")
    if payload.mode != "demo":
        if os.environ.get("BTS_TRIO_ENABLE_AI") != "1":
            raise HTTPException(503, detail="live_disabled")
        if not os.environ.get("OPENAI_API_KEY") or not os.environ.get("OPENAI_MODEL"):
            raise HTTPException(503, detail="configuration_required")
    if not active_run.acquire(blocking=False):
        raise HTTPException(429, detail="run_in_progress")
    try:
        result, events = run_question(payload.question, payload.mode)
        # Return observable events; the underlying logger redacts credentials.
        return {"result": result, "events": events, "data_scope": "repository_snapshot"}
    finally:
        active_run.release()
