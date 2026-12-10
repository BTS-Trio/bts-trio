"""Read public chart/reference metadata and current-revision review state.

No writes, article bodies, reviewer details or credentials leave this module.
"""
import logging
from datetime import date
from urllib.parse import urlsplit

from . import database

log = logging.getLogger(__name__)


def public_chart_history(value):
    """Expose only the bounded weekly series the chart renderer understands."""
    if not isinstance(value, dict):
        return None
    positions = value.get('positions')
    if not isinstance(positions, list) or not 1 <= len(positions) <= 600:
        return None
    if any(type(rank) is not int or not 1 <= rank <= 200 for rank in positions):
        return None
    try:
        start = date.fromisoformat(value['start_date'])
        end = date.fromisoformat(value['end_date'])
        url = urlsplit(value['source_url'])
    except (KeyError, TypeError, ValueError):
        return None
    if (end - start).days != 7 * (len(positions) - 1):
        return None
    if url.scheme != 'https' or not url.hostname or url.username or url.password:
        return None
    source = value.get('source')
    if not isinstance(source, str) or not source.strip() or len(source) > 500:
        return None
    result = {'start_date': start.isoformat(), 'end_date': end.isoformat(),
              'positions': list(positions), 'source': source, 'source_url': url.geturl()}
    try:
        result['checked_on'] = date.fromisoformat(value['checked_on']).isoformat()
    except (KeyError, TypeError, ValueError):
        pass
    return result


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
                           'chart_status', 'date_type', 'album_id', 'chart_code', 'period_start', 'period_end',
                           'checked_on', 'current_week_rank',
                           'peak_position', 'weeks_on_chart', 'verified_on', 'aliases',
                           'topic_ids', 'note', 'verification_note', 'record_type',
                           'published_at', 'collected_at', 'source_updated_at', 'date_basis',
                           'activity_section', 'activity_type', 'video_id', 'collection_provider')
                public = {key: body[key] for key in allowed if key in body}
                year = body.get('award_year')
                if type(year) in (str, int) and str(year).isdigit() and len(str(year)) == 4 and 1000 <= int(year) <= 9999:
                    public['award_year'] = str(year)
                award_result = body.get('award_result')
                if isinstance(award_result, str) and award_result in ('nominee', 'nominated', 'winner', 'won'):
                    public['award_result'] = award_result
                for field in ('award_name', 'award_category'):
                    value = body.get(field)
                    if isinstance(value, str) and 0 < len(value.strip()) <= 500:
                        public[field] = value.strip()
                try:
                    public['award_date'] = date.fromisoformat(body['award_date']).isoformat()
                except (KeyError, TypeError, ValueError):
                    pass
                if body.get('date_precision') in ('연도', '월', '일자', 'year', 'month', 'day'):
                    public['date_precision'] = body['date_precision']
                history = public_chart_history(body.get('chart_history')) if kind == 'chart' else None
                if history:
                    public.update(chart_history=history, chart_history_data_source='database')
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
                             'kind': 'chart_exit' if body_kind == 'chart_exit' else public_kind,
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

