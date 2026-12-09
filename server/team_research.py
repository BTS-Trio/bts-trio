import json
import logging
from pathlib import Path

from fastapi import APIRouter, HTTPException
from psycopg import Error
from psycopg.rows import dict_row

from . import database


router = APIRouter(prefix="/api")
log = logging.getLogger(__name__)
TAE_RADAR_SNAPSHOT = Path(__file__).with_name("tae_chart_radar.json")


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
    warnings = []
    try:
        data = json.loads(TAE_RADAR_SNAPSHOT.read_text(encoding="utf-8"))
        reentries = data.get("reentries", [])
        snapshot = data["records"] + reentries
    except (OSError, ValueError, KeyError):
        log.warning("Tae radar snapshot is unavailable")
        reentries = []
        snapshot = None
        warnings.append('보관 파일의 차트 후보를 읽지 못했습니다. DB에서 읽은 후보만 표시할 수 있습니다.')
    try:
        reviewed = read_records("""
        SELECT c.id, c.title, c.reason, c.status,
               c.body ->> 'chart' AS chart, c.body ->> 'market' AS market,
               c.body ->> 'type' AS type,
               (SELECT jsonb_build_object('id', e.id, 'week', e.body ->> 'week',
                    'rank', e.body -> 'rank', 'source_name', e.source_name, 'source_url', e.source_url)
                FROM bts_trio.records e JOIN bts_trio.candidate_sources s ON s.record_id=e.id
                WHERE s.candidate_id=c.id AND e.id=c.body #>> '{last_ranked,evidence_id}'
                  AND e.kind='chart') AS last_ranked,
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
        ORDER BY later.body ->> 'week' DESC, c.title, c.id
        """)
        database_state = 'connected'
    except HTTPException as error:
        if error.status_code != 503 or snapshot is None:
            raise
        reviewed = []
        database_state = 'unavailable'
        warnings.append('차트 후보 DB 조회를 확인하지 못해 보관 파일을 표시합니다. 최신 DB 반영과 검토 상태는 미확인입니다.')

    reviewed_ids = {record["id"] for record in reviewed}
    reviewed_pairs = {
        (record["previous"]["id"], record["current"]["id"]) for record in reviewed
    }
    reentries_by_id = {record["id"]: record for record in reentries}
    reentries_by_pair = {
        (record["previous"]["id"], record["current"]["id"]): record
        for record in reentries
    }
    records = []
    for record in reviewed:
        if record["status"] == "dismissed":
            continue
        pair = (record["previous"]["id"], record["current"]["id"])
        reentry = reentries_by_id.get(record["id"], reentries_by_pair.get(pair))
        if reentry:
            record = {**record, **reentry, "id": record["id"], "status": record["status"]}
        records.append({**record, 'data_source': 'database'})
    records.extend(
        {**record, 'data_source': 'json'} for record in (snapshot or [])
        if record["id"] not in reviewed_ids
        and (record["previous"]["id"], record["current"]["id"]) not in reviewed_pairs
    )
    records.sort(key=lambda record: record["current"]["week"] or "", reverse=True)
    counts = {source: sum(row['data_source'] == source for row in records)
              for source in ('database', 'json')}
    return {'records': records, 'database_state': database_state,
            'data_source_counts': counts, 'warnings': warnings,
            'human_review_required': True,
            'note': '저장된 주차 비교로 찾은 조사 후보입니다. 사실 검증·사람 승인과 별개이며 실시간 순위를 뜻하지 않습니다.'}
