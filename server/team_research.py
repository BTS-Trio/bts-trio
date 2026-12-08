import logging

from fastapi import APIRouter, HTTPException
from psycopg import Error
from psycopg.rows import dict_row

from . import database


router = APIRouter(prefix="/api")
log = logging.getLogger(__name__)


def read_records(query):
    if not database.is_configured():
        raise HTTPException(503, detail="research_database_unavailable")
    try:
        with database.connect(timeout=5) as conn:
            with conn.cursor(row_factory=dict_row) as cursor:
                cursor.execute(query)
                return cursor.fetchall()
    except Error as error:
        log.warning("Team research read failed (%s)", database.classify(error))
        raise HTTPException(503, detail="research_database_unavailable") from None


@router.get("/members")
def member_profiles():
    return {"records": read_records("""
        SELECT id, title, source_name, source_url,
               body ->> 'record' AS description
        FROM bts_trio.records
        WHERE kind = 'reference' AND body ->> 'kind' = 'member'
        ORDER BY id
    """)}


@router.get("/radar")
def radar_candidates():
    return {"records": read_records("""
        SELECT c.id, c.title, c.reason, c.status,
               c.body ->> 'chart' AS chart, c.body ->> 'market' AS market,
               jsonb_build_object(
                   'id', earlier.id, 'week', earlier.body ->> 'week',
                   'rank', earlier.body -> 'rank',
                   'source_name', earlier.source_name, 'source_url', earlier.source_url
               ) AS previous,
               jsonb_build_object(
                   'id', later.id, 'week', later.body ->> 'week',
                   'rank', later.body -> 'rank',
                   'source_name', later.source_name, 'source_url', later.source_url
               ) AS current
        FROM bts_trio.candidates AS c
        JOIN bts_trio.candidate_sources AS previous_link
          ON previous_link.candidate_id = c.id
         AND previous_link.record_id = c.body #>> '{previous,evidence_id}'
        JOIN bts_trio.records AS earlier
          ON earlier.id = previous_link.record_id AND earlier.kind = 'chart'
        JOIN bts_trio.candidate_sources AS current_link
          ON current_link.candidate_id = c.id
         AND current_link.record_id = c.body #>> '{current,evidence_id}'
        JOIN bts_trio.records AS later
          ON later.id = current_link.record_id AND later.kind = 'chart'
        WHERE c.status <> 'dismissed'
        ORDER BY later.body ->> 'week' DESC, c.title, c.id
    """)}
