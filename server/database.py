"""Optional shared PostgreSQL (GCP Cloud SQL) connection.

Reads only DATABASE_URL. The address, user name and password are never logged
or returned. The existing SQLite stores are not switched by this module.
"""

import logging
import os
from contextlib import contextmanager

log = logging.getLogger(__name__)

SCHEMA = "bts_trio"
TABLES = (
    "team_members", "records", "record_versions", "drafts", "draft_sources",
    "reviews", "candidates", "candidate_sources", "jobs", "audit_log",
)


def database_url():
    return os.environ.get("DATABASE_URL", "").strip()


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
        log.warning("Shared database check failed (%s)", type(error).__name__)
        return {"configured": True, "connected": False, "error": type(error).__name__}
    return {
        "configured": True,
        "connected": True,
        "server_version": version,
        "schema_tables": tables,
        "schema_ready": tables == len(TABLES),
    }
