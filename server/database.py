"""Optional shared PostgreSQL (GCP Cloud SQL) connection.

Reads only DATABASE_URL. The address, user name and password are never logged
or returned. The existing SQLite stores are not switched by this module.
"""

import logging
import os
import time
from contextlib import contextmanager
from datetime import datetime, timezone

log = logging.getLogger(__name__)
CACHE_SECONDS = 60
_cache = {}

SCHEMA = "bts_trio"
TABLES = (
    "team_members", "records", "record_versions", "drafts", "draft_sources",
    "reviews", "candidates", "candidate_sources", "jobs", "audit_log",
)


def database_url():
    """DATABASE_URL, forgiving common copy-paste slips from .env into a dashboard.

    `DATABASE_URL='postgresql://...'` pasted whole into Render becomes a value with
    the name and quotes still attached, which libpq rejects (ProgrammingError).
    """
    url = os.environ.get("DATABASE_URL", "").strip()
    if url.upper().startswith("DATABASE_URL="):
        url = url[len("DATABASE_URL="):].strip()
    while len(url) >= 2 and url[0] == url[-1] and url[0] in "'\"":
        url = url[1:-1].strip()
    return url


# Safe, secret-free explanations for the team (error text itself is never shown).
HINTS = {
    "invalid_url": "DATABASE_URL 형식 오류: 따옴표·공백 없이 postgresql://… 한 줄로 넣고, 비밀번호의 @ # / : % 는 %40 %23 %2F %3A %25로 바꾸세요.",
    "connection_failed": "DB 서버에 닿지 못함: 이 서버(또는 PC)의 IP가 GCP 승인된 네트워크에 있는지, 비밀번호가 맞는지 확인하세요.",
    "permission_denied": "접속은 됐지만 권한 없음: 이 계정에 bts_trio 스키마 GRANT가 필요합니다.",
    "schema_missing": "bts_trio 표를 찾지 못함: 주소의 DB 이름이 bts_trio인지, 001 스키마를 실행했는지 확인하세요.",
    "unknown": "알 수 없는 DB 오류: 오류 종류 이름을 팀에 공유하세요.",
}


def classify(error):
    """Map an exception to a HINTS key without reading its message."""
    try:
        import psycopg
        from psycopg import errors
    except ImportError:  # pragma: no cover
        return "unknown"
    if isinstance(error, errors.InsufficientPrivilege):
        return "permission_denied"
    if isinstance(error, (errors.UndefinedTable, errors.InvalidSchemaName, errors.InvalidCatalogName)):
        return "schema_missing"
    if type(error) is psycopg.ProgrammingError:  # raised by libpq for a malformed conninfo
        return "invalid_url"
    if isinstance(error, psycopg.OperationalError):
        return "connection_failed"
    return "unknown"


def is_configured():
    return bool(database_url())


@contextmanager
def connect(timeout=10):
    """Open one connection. SSL is required unless the URL sets sslmode itself."""
    url = database_url()
    if not url:
        raise RuntimeError("Set DATABASE_URL to use the shared PostgreSQL database.")
    import psycopg

    options = {} if "sslmode=" in url else {"sslmode": "require"}
    with psycopg.connect(url, connect_timeout=timeout, application_name="bts-trio", **options) as conn:
        yield conn


def status(timeout=5):
    """Small connection check for the team: no secrets, no row data."""
    if not is_configured():
        return {"configured": False, "connected": False}
    try:
        with connect(timeout=timeout) as conn:
            version, tables = conn.execute(
                "SELECT current_setting('server_version'),"
                " (SELECT count(*) FROM information_schema.tables"
                "  WHERE table_schema = %s AND table_name = ANY(%s))",
                (SCHEMA, list(TABLES)),
            ).fetchone()
    except Exception as error:  # report only the error type, never the URL
        reason = classify(error)
        log.warning("Shared database check failed (%s, %s): %s", type(error).__name__, reason, HINTS[reason])
        return {"configured": True, "connected": False, "error": type(error).__name__,
                "reason": reason, "hint": HINTS[reason]}
    return {
        "configured": True,
        "connected": True,
        "server_version": version,
        "schema_tables": tables,
        "schema_ready": tables == len(TABLES),
    }


def load_bodies(kind, timeout=5):
    """Saved JSON bodies of one kind from bts_trio.records, or None when unavailable.

    Results (and failures) are kept for CACHE_SECONDS so pages stay fast and a
    down database does not slow every request.
    """
    if not is_configured():
        return None
    now = time.monotonic()
    cached = _cache.get(kind)
    if cached and now - cached[0] < CACHE_SECONDS:
        return cached[1]
    try:
        with connect(timeout=timeout) as conn:
            rows = [row[0] for row in conn.execute(
                "SELECT body FROM bts_trio.records WHERE kind = %s", (kind,))]
    except Exception as error:  # fall back to JSON; never expose the URL
        reason = classify(error)
        log.warning("Shared database read failed (%s, %s); using JSON files. %s",
                    type(error).__name__, reason, HINTS[reason])
        rows = None
    _cache[kind] = (now, rows)
    return rows


def clear_cache():
    _cache.clear()


def overlay(payload, key, kind, sort_field):
    """Replace payload[key] with database rows when the database has them.

    The JSON file still supplies the collection-run metadata (status, sources) and
    is used as-is when the database is not configured, down or empty.
    """
    rows = load_bodies(kind)
    if not rows:
        return {**payload, "data_source": "json"}
    # Newest first; rows with the same date keep the JSON file's order.
    position = {r.get("id"): i for i, r in enumerate(payload.get(key) or []) if isinstance(r, dict)}
    rows = sorted(rows, key=lambda r: (position.get(r.get("id"), len(position)), str(r.get("id") or "")))
    rows.sort(key=lambda r: str(r.get(sort_field) or ""), reverse=True)
    result = {**payload, key: rows, "total_count": len(rows), "data_source": "database"}
    # A DB row's collection date is not proof that a whole scheduled run passed.
    # Keep the file's run timestamps intact, but date the displayed data from DB.
    collected = []
    for row in rows:
        value = row.get("collected_at")
        if not isinstance(value, str):
            continue
        try:
            stamp = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            continue
        if stamp.tzinfo is not None:
            collected.append(stamp.astimezone(timezone.utc))
    result["collection_metadata_source"] = "json_snapshot"
    if collected:
        result["data_last_collected_at"] = max(collected).isoformat()
        result["file_last_updated"] = payload.get("last_updated")
        result["last_updated"] = result["data_last_collected_at"]
    if "track_count" in payload:
        result["track_count"] = sum(len(r.get("tracks") or []) for r in rows)
    return result
