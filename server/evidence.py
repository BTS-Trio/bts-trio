import json
import logging
import os
from datetime import date
from pathlib import Path
from typing import Literal
from urllib.error import URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

from fastapi import HTTPException
from pydantic import BaseModel, Field, ValidationError

from .evidence_search import filter_records


class Evidence(BaseModel):
    id: str
    title: str
    kind: Literal["grammy", "popup", "tour", "member", "impact"]
    category: str
    record: str
    source: str
    url: str
    event_date: date | None
    verified_on: date
    aliases: list[str] = Field(default_factory=list, exclude=True)


columns = "id,title,kind,category,record,source,url,event_date,verified_on,aliases"
log = logging.getLogger(__name__)
project_url = os.environ.get("SUPABASE_URL", "").strip().rstrip("/")
secret_key = os.environ.get("SUPABASE_SECRET_KEY", "").strip()
galaxy_records = [
    Evidence.model_validate(row)
    for row in json.loads(Path(__file__).with_name("galaxy_evidence.json").read_text(encoding="utf-8-sig"))
]
local_records = [
    Evidence.model_validate(row)
    for row in json.loads(Path(__file__).with_name("evidence.json").read_text(encoding="utf-8-sig"))
] + galaxy_records


def merge_galaxy_records(rows: list[Evidence], filters: dict[str, str]) -> list[Evidence]:
    stored_ids = {row.id for row in rows}
    return rows + [
        row for row in galaxy_records
        if row.id not in stored_ids and all(getattr(row, key) == value[3:] for key, value in filters.items())
    ]


if project_url or secret_key:
    address = urlsplit(project_url)
    if (
        address.scheme != "https" or not (address.hostname or "").endswith(".supabase.co")
        or address.netloc != address.hostname or address.path or address.query or address.fragment
        or not secret_key.startswith("sb_secret_")
    ):
        raise RuntimeError("Set SUPABASE_URL and SUPABASE_SECRET_KEY together.")


def shared_records() -> list[Evidence]:
    """Evidence rows from the shared PostgreSQL (kind=reference), else the local JSON."""
    from . import database

    bodies = database.load_bodies("reference")
    if bodies:
        try:
            rows = [Evidence.model_validate(body) for body in bodies]
            return sorted(rows, key=lambda r: (r.event_date is None, r.event_date or date.min, r.id))
        except ValidationError:
            log.warning("Shared database evidence rows did not match; using evidence.json")
    return local_records


def load_evidence(*, limit: int = 1000, **filters: str) -> list[Evidence]:
    if "id" in filters:
        bundled_record = merge_galaxy_records([], filters)
        if bundled_record:
            return bundled_record[:limit]
    if not project_url:
        rows = shared_records()
        filtered = [row for row in rows if all(getattr(row, key) == value[3:] for key, value in filters.items())]
        return merge_galaxy_records(filtered, filters)[:limit]

    query = urlencode({"select": columns, "order": "event_date.asc.nullslast,id.asc", "limit": limit, **filters})
    request = Request(f"{project_url}/rest/v1/bts_evidence?{query}", headers={"apikey": secret_key})
    try:
        with urlopen(request, timeout=6) as response:
            rows = [Evidence.model_validate(row) for row in json.load(response)]
            return merge_galaxy_records(rows, filters)[:limit]
    except (URLError, OSError, ValueError, ValidationError) as error:
        log.warning("Supabase evidence request failed (%s)", type(error).__name__)
        raise HTTPException(status_code=503, detail="근거 자료에 일시적으로 연결할 수 없습니다.") from None


def retrieve(question: str) -> list[Evidence]:
    records = load_evidence()
    found = filter_records([
        row.model_dump(mode="json", exclude={"aliases"}) | {"aliases": row.aliases}
        for row in records
    ], question)
    by_id = {row.id: row for row in records}
    return [by_id[row["id"]] for row in found]
