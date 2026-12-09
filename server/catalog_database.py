"""Read public chart/reference metadata and current-revision review state.

No writes, article bodies, reviewer details or credentials leave this module.
"""
import logging

from . import database

log = logging.getLogger(__name__)


def read_catalog():
    if not database.is_configured():
        return None, 'not_configured'
    try:
        with database.connect(timeout=5) as conn:
            # Only an explicit review of the current version can approve it.
            result = conn.execute("""
                SELECT r.id, r.title, r.kind, r.source_name, r.source_url,
                       r.body, r.revision, r.updated_at,
                       (SELECT v.decision FROM bts_trio.reviews v
                        WHERE v.record_id = r.id AND v.record_revision = r.revision
                        ORDER BY v.created_at DESC, v.id DESC LIMIT 1)
                FROM bts_trio.records r
                WHERE r.kind IN ('chart', 'reference')
                ORDER BY r.id
            """)
            rows = []
            for rid, title, kind, source, url, body, revision, updated, decision in result:
                if not isinstance(body, dict) or body.get('is_demo') or body.get('kind') == 'member':
                    continue
                # Public metadata only: do not spread arbitrary DB body fields.
                allowed = ('id', 'kind', 'category', 'record', 'event_date', 'date',
                           'week', 'rank', 'chart', 'country', 'market', 'song_id',
                           'album_id', 'chart_code', 'period_start', 'period_end',
                           'checked_on', 'current_week_rank',
                           'peak_position', 'weeks_on_chart', 'verified_on', 'aliases',
                           'topic_ids', 'note', 'verification_note', 'record_type')
                public = {key: body[key] for key in allowed if key in body}
                for field in ('aliases', 'topic_ids'):
                    values = public.get(field)
                    public[field] = [v for v in values if isinstance(v, str)] if isinstance(values, list) else []
                # Legacy evidence has a storage prefix but keeps its public ID.
                public_id = body.get('id') if rid == 'EVIDENCE-' + str(body.get('id', '')) else rid
                body_kind = body.get('kind')
                if kind == 'chart':
                    weekly = body_kind == 'chart_observation' or (
                        body.get('chart_code') and (body.get('song_id') or body.get('album_id'))
                        and 'rank' in body
                    )
                    public_kind = 'chart_observation' if weekly else 'chart'
                else:
                    public_kind = body_kind if isinstance(body_kind, str) else 'reference'
                rows.append({**public, 'id': public_id, 'title': title,
                             'kind': public_kind,
                             'source': source, 'url': url, 'source_url': url,
                             'db_record_id': rid, 'revision': revision,
                             'data_source': 'database',
                             'updated_at': updated.isoformat() if updated else None,
                             'review_status': decision or 'pending',
                             'human_review': 'approved' if decision == 'approved' else 'pending'})
            return rows, 'connected'
    except Exception as error:
        reason = database.classify(error)
        log.warning('Catalog DB read failed (%s); using repository fallback', reason)
        return None, reason
