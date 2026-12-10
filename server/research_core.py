"""Local research pipeline. Imported values remain unverified until human review."""

import hashlib
import json
import os
import sqlite3
import uuid
from contextlib import contextmanager
from functools import wraps
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlsplit

from .evidence_search import search_records
from .chart_observations import load_weekly_observations, weekly_observation_text

ROOT = Path(__file__).resolve().parent.parent
SNAPSHOT = ROOT / "data/team/tae_standard_20261203.json"
KST = timezone(timedelta(hours=9))


def now():
    return datetime.now(KST).isoformat(timespec="seconds")


def digest(value):
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True).encode()).hexdigest()


def safe_url(value):
    url = urlsplit(value)
    if url.scheme not in {"https", "http"} or not url.hostname or url.username or url.password:
        raise ValueError("Invalid source URL")
    return value


def optional_int(value, maximum=None):
    if value in (None, ""):
        return None
    if isinstance(value, bool) or not str(value).isdigit():
        raise ValueError("Invalid numeric value")
    result = int(value)
    if result < 1 or (maximum is not None and result > maximum):
        raise ValueError("Numeric value outside range")
    return result


def normalize_team(raw):
    kind = raw["자료 구분"]
    required = ["프로젝트 ID", "표준 제목", "출처명", "날짜 정밀도"]
    if any(not str(raw.get(k, "")).strip() for k in required):
        raise ValueError("Required field missing")
    peak = optional_int(raw.get("최고 순위"), 100) if kind == "미국 차트" else None
    weeks = optional_int(raw.get("진입 주 수")) if kind == "미국 차트" else None
    return {
        "id": raw["프로젝트 ID"], "title": raw["표준 제목"],
        "kind": kind, "song_id": raw.get("곡 ID") or None,
        "aliases": [raw["표준 제목"]], "source": raw["출처명"],
        "url": safe_url(raw["source_url"]),
        "source_status": raw.get("확인 상태") or "미확인",
        "record": " / ".join(str(raw.get(k, "")) for k in
                 ["자료 구분", "원본 날짜", "표준 차트명", "최고 순위", "진입 주 수", "검증·수집 메모"]),
        "metric_scope": "chart_summary" if kind == "미국 차트" else "reference",
        "peak_position": peak, "weeks_on_chart": weeks,
        "country": raw.get("국가 코드") or None,
        "chart": raw.get("표준 차트명") or None,
        "original_date": raw.get("원본 날짜"),
        "date_precision": raw.get("날짜 정밀도"),
        "start_date": raw.get("시작일") or None, "end_date": raw.get("종료일") or None,
        "review_status": "pending", "original": raw,
    }


def apply_chart_summary_updates(rows):
    """Overlay dated official summaries while preserving the original team sheet."""
    patch = json.loads((ROOT / "data/team/chart_summary_updates_20261210.json").read_text(encoding="utf-8"))
    checked_on = date.fromisoformat(patch["checked_on"]).isoformat()
    source_url = safe_url(patch["source_url"])
    indexed = {row["id"]: row for row in rows}
    seen = set()
    result = [dict(row) for row in rows]
    positions = {row["id"]: i for i, row in enumerate(result)}
    for update in patch["records"]:
        identifier = update["id"]
        if identifier in seen or identifier not in indexed:
            raise ValueError("Invalid summary update ID")
        seen.add(identifier)
        original = indexed[identifier]
        if (original.get("metric_scope") != "chart_summary"
                or original.get("song_id") != update["song_id"]
                or original.get("chart") != patch["chart"]
                or original.get("country") != patch["country"]):
            raise ValueError("Summary update scope mismatch")
        peak = optional_int(update["peak_position"], 100)
        weeks = optional_int(update["weeks_on_chart"])
        if peak is None or weeks is None:
            raise ValueError("Summary update requires verified values")
        peak_date = date.fromisoformat(update["peak_date"]).isoformat()
        if peak_date > checked_on:
            raise ValueError("Summary peak date is after verification date")
        row = result[positions[identifier]]
        row.update(peak_position=peak, weeks_on_chart=weeks,
                   source=patch["source_name"], url=source_url,
                   source_status="공식 원문 대조 · " + checked_on,
                   summary_as_of=checked_on, peak_date=peak_date)
        row["record"] = (f'{row["title"]} / {patch["chart"]} / 최고 순위 {peak}위 / 누적 진입 {weeks}주'
                         f' / 공식 이력 확인일 {checked_on} / 첫 진입일 {row.get("original_date")}'
                         ' / 특정 주의 순위나 연속 진입 기간을 뜻하지 않음')
    return result


def atomic(method):
    @wraps(method)
    def wrapped(self, *args, **kwargs):
        if getattr(self, '_active_db', None) is not None:
            return method(self, *args, **kwargs)
        with self.connect() as db:
            self._active_db = db
            try:
                return method(self, *args, **kwargs)
            finally:
                self._active_db = None
    return wrapped


class ResearchStore:
    def __init__(self, path=None):
        self.backend = 'postgres' if path is None and os.environ.get('BTS_TRIO_RESEARCH_BACKEND') == 'postgres' else 'sqlite'
        if self.backend == 'postgres':
            # Validate configuration/migration; never fall back on hosted writes.
            with self.connect():
                pass
            return
        self.path = Path(path or os.environ.get("BTS_TRIO_RESEARCH_DB", ROOT / "var/research.sqlite3"))
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.connect() as db:
            db.executescript("""
            CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY, body TEXT NOT NULL,
                revision INTEGER NOT NULL, hash TEXT NOT NULL, updated_at TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS versions(id INTEGER PRIMARY KEY AUTOINCREMENT,
                record_id TEXT NOT NULL REFERENCES records(id), revision INTEGER NOT NULL,
                body TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(record_id, revision));
            CREATE TABLE IF NOT EXISTS candidates(id TEXT PRIMARY KEY, body TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS drafts(id TEXT PRIMARY KEY, body TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS reviews(id TEXT PRIMARY KEY, entity_type TEXT NOT NULL,
                entity_id TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY AUTOINCREMENT,
                event TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY, body TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS draft_versions(id INTEGER PRIMARY KEY AUTOINCREMENT,
                draft_id TEXT NOT NULL REFERENCES drafts(id), body TEXT NOT NULL, created_at TEXT NOT NULL);
            """)

    @contextmanager
    def connect(self):
        if getattr(self, '_active_db', None) is not None:
            yield self._active_db
            return
        if self.backend == 'postgres':
            from .research_postgres import connect
            with connect() as db:
                yield db
            return
        db = sqlite3.connect(self.path, timeout=10)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        try:
            with db:
                yield db
        finally:
            db.close()

    @staticmethod
    def audit(db, event, body):
        db.execute("INSERT INTO audit(event,body,created_at) VALUES(?,?,?)",
                   (event, json.dumps(body, ensure_ascii=False), now()))

    @atomic
    def import_records(self, rows, provenance):
        identifiers = [r["id"] for r in rows]
        if len(identifiers) != len(set(identifiers)):
            raise ValueError("Duplicate record IDs in import")
        inserted = updated = unchanged = 0
        with self.connect() as db:
            for original in rows:
                row = dict(original)
                if not row.get("id") or not row.get("title"):
                    raise ValueError("Missing record ID or title")
                safe_url(row["url"])
                row["review_status"] = "pending"
                row["provenance"] = provenance
                body = json.dumps(row, ensure_ascii=False, sort_keys=True)
                hashed = digest(row)
                old = db.execute("SELECT * FROM records WHERE id=?", (row["id"],)).fetchone()
                if old and old["hash"] == hashed:
                    unchanged += 1
                    continue
                revision = old["revision"]+1 if old else 1
                db.execute("INSERT INTO records VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body,revision=excluded.revision,hash=excluded.hash,updated_at=excluded.updated_at",
                           (row["id"], body, revision, hashed, now()))
                db.execute("INSERT INTO versions(record_id,revision,body,created_at) VALUES(?,?,?,?)",
                           (row["id"], revision, body, now()))
                self.audit(db, "record_updated" if old else "record_imported", {"id": row["id"], "revision": revision})
                if old:
                    updated += 1
                else:
                    inserted += 1
            self.audit(db, "import_completed", {"inserted": inserted, "updated": updated, "unchanged": unchanged})
        return {"inserted": inserted, "updated": updated, "unchanged": unchanged}

    def bootstrap(self):
        snapshot = json.loads(SNAPSHOT.read_text(encoding="utf-8"))
        rows = apply_chart_summary_updates([normalize_team(r) for r in snapshot["records"]])
        summary = self.import_records(rows, {"type": "team_sheet_snapshot", "sheet_id": snapshot["source_spreadsheet_id"],
                   "sheet": snapshot["source_sheet"], "retrieved_on": snapshot["retrieved_on"], "hash": digest(snapshot)})
        legacy = json.loads((ROOT / "server/evidence.json").read_text(encoding="utf-8-sig"))
        self.import_records(legacy, {"type": "legacy_repository_snapshot", "hash": digest(legacy)})
        weekly = [
            {**row, "kind": "chart_observation", "metric_scope": "chart_observation",
             "event_date": row["date"], "url": row["source_url"],
             "record": weekly_observation_text(row)}
            for row in load_weekly_observations(ROOT)
        ]
        if weekly:
            self.import_records(weekly, {"type": "weekly_chart_snapshot"})
        return summary

    def get(self, entity_type, identifier):
        table = {"record": "records", "candidate": "candidates", "draft": "drafts"}.get(entity_type)
        if not table:
            raise ValueError("Unknown entity type")
        with self.connect() as db:
            row = db.execute("SELECT body FROM "+table+" WHERE id=?", (identifier,)).fetchone()
        if row is None:
            raise KeyError(identifier)
        return json.loads(row["body"])

    def list(self, entity_type):
        table = {"record": "records", "candidate": "candidates", "draft": "drafts"}[entity_type]
        with self.connect() as db:
            return [json.loads(r["body"]) for r in db.execute("SELECT body FROM "+table+" ORDER BY id")]

    def search(self, question):
        return search_records(self.list("record"), question)

    def detect(self):
        """Flag missing summary values. Never infer weekly movements from peaks."""
        found = []
        for row in self.list("record"):
            if row.get("metric_scope") != "chart_summary":
                continue
            missing = [k for k in ["peak_position", "weeks_on_chart"] if row.get(k) is None]
            if not missing:
                continue
            found.append({"id": "CHECK-"+row["id"], "type": "missing_summary",
                "title": row["title"]+" 자료 보완 필요", "reason": "Missing: "+", ".join(missing),
                "evidence_ids": [row["id"]], "status": "pending", "missing_fields": missing,
                "causation": "not_inferred", "source_scope": "team_snapshot"})
        with self.connect() as db:
            # Replace only this detector's output; other detector types are preserved.
            for row in db.execute("SELECT id,body FROM candidates").fetchall():
                if json.loads(row["body"]).get("type") == "missing_summary":
                    db.execute("DELETE FROM candidates WHERE id=?", (row["id"],))
            for candidate in found:
                db.execute("INSERT OR REPLACE INTO candidates VALUES(?,?)", (candidate["id"], json.dumps(candidate, ensure_ascii=False)))
            self.audit(db, "missing_summary_detection", {"count": len(found)})
        return found

    def verify(self, record_id, field, expected):
        row = self.get("record", record_id)
        allowed = {"title", "peak_position", "weeks_on_chart", "country", "chart"}
        if row.get("metric_scope") == "chart_observation":
            allowed.update({"event_date", "period_start", "period_end", "rank"})
        actual = row.get(field) if field in allowed else None
        numeric = field in {"peak_position", "weeks_on_chart", "rank"}
        if actual is None:
            verdict = "insufficient"
        elif numeric and (isinstance(expected, bool) or not isinstance(expected, (int, float))):
            verdict = "insufficient"
        else:
            verdict = "match" if actual == expected else "mismatch"
        result = {"id": uuid.uuid4().hex, "record_id": record_id, "field": field,
                  "expected": expected, "actual": actual, "verdict": verdict,
                  "scope": "comparison_with_imported_record_not_external_fact_verification",
                  "record_hash": digest(row), "human_review": "pending", "at": now()}
        with self.connect() as db:
            self.audit(db, "claim_compared", result)
        return result

    @atomic
    def make_draft(self, record_ids):
        if not record_ids or len(record_ids) > 8 or len(set(record_ids)) != len(record_ids):
            raise ValueError("Select one to eight distinct records")
        records = [self.get("record", identifier) for identifier in record_ids]
        lines = []
        for row in records:
            if row.get("metric_scope") == "chart_summary":
                peak = str(row["peak_position"])+"위" if row.get("peak_position") is not None else "확인 보류"
                weeks = str(row["weeks_on_chart"])+"주" if row.get("weeks_on_chart") is not None else "확인 보류"
                if row.get("summary_as_of"):
                    lines.append(f"{row['source']}의 {row['summary_as_of']} 확인 기준 이력에는 "
                                 f"{row['title']}의 {row.get('chart')} 최고 순위가 {peak}, "
                                 f"누적 진입 기간이 {weeks}로 기록돼 있다. "
                                 f"첫 진입일 {row.get('original_date')} 당시의 누적 수치나 현재 주간 순위를 뜻하지 않는다. [{row['id']}]")
                else:
                    lines.append(f"팀 조사표에는 {row['title']}의 {row.get('chart')} 최고 순위가 {peak}, 누적 진입 기간이 {weeks}로 기록돼 있다. [{row['id']}]")
            elif row.get("metric_scope") == "news_metadata":
                lines.append(f"{row['source']}의 보도 목록에 ‘{row['title']}’라는 제목이 등록돼 있다. "
                             f"표시된 게시일은 {row['published_at']}이다. [{row['id']}]\n"
                             f"원문 확인 주소: {row['url']}\n"
                             "기사 본문과 사건의 사실 여부는 사람이 따로 확인해야 한다.")
            else:
                lines.append(f"저장 자료에는 {row['title']}에 관해 다음 내용이 기록돼 있다: {row.get('record', '')} [{row['id']}]")
        draft = {"id": "DRAFT-"+uuid.uuid4().hex[:12], "title": "BTS 자료 조사 기사 초안",
                 "text": "\n\n".join(lines)+"\n\n이 초안은 미검증 저장 자료를 요약한 것으로 원문 대조와 편집자 검토가 필요하다.",
                 "evidence_ids": record_ids, "evidence_hashes": {r["id"]: digest(r) for r in records},
                 "status": "pending", "generator": "rule_template_not_llm", "created_at": now()}
        with self.connect() as db:
            db.execute("INSERT INTO drafts VALUES(?,?)", (draft["id"], json.dumps(draft, ensure_ascii=False)))
            self.audit(db, "draft_created", {"id": draft["id"], "evidence_ids": record_ids})
        return draft

    @atomic
    def review(self, entity_type, identifier, decision, reviewer, note, source_url="", source_quote="", expected_hash=None):
        entity = self.get(entity_type, identifier)
        if expected_hash is not None and expected_hash != digest(entity):
            raise ValueError('Entity changed; reload before reviewing')
        if entity_type not in {"record", "draft"} or decision not in {"approved", "rejected", "correction_requested"}:
            raise ValueError("Invalid review")
        if not reviewer.strip() or not note.strip():
            raise ValueError("Reviewer and reason required")
        if entity_type == "record" and decision == "approved":
            safe_url(source_url)
            if not source_quote.strip():
                raise ValueError("Source quote required for source approval")
        event = {"id": uuid.uuid4().hex, "entity_type": entity_type, "entity_id": identifier,
                 "decision": decision, "reviewer": reviewer.strip(), "note": note.strip(),
                 "source_url": source_url, "source_quote": source_quote,
                 "entity_hash": digest(entity), "at": now(), "kind": "human_submitted_review"}
        with self.connect() as db:
            db.execute("INSERT INTO reviews(id,entity_type,entity_id,body,created_at) VALUES(?,?,?,?,?)", (event["id"], entity_type, identifier, json.dumps(event, ensure_ascii=False), now()))
            self.audit(db, "human_review_submitted", event)
        return event

    def latest_review(self, entity_type, identifier):
        with self.connect() as db:
            row = db.execute("SELECT body FROM reviews WHERE entity_type=? AND entity_id=? ORDER BY rowid DESC LIMIT 1", (entity_type, identifier)).fetchone()
        if not row:
            return {"decision": "pending"}
        review = json.loads(row["body"])
        if review["entity_hash"] != digest(self.get(entity_type, identifier)):
            return {"decision": "stale_review"}
        return review

    @atomic
    def draft_review_packet(self, identifier):
        draft = self.get("draft", identifier)
        sources, blockers = [], []
        review = self.latest_review("draft", identifier)
        if review["decision"] != "approved":
            blockers.append("기사 초안의 사람 승인이 필요합니다.")
        for rid in draft["evidence_ids"]:
            record = self.get("record", rid)
            source_review = self.latest_review("record", rid)
            unchanged = digest(record) == draft["evidence_hashes"][rid]
            if not unchanged:
                blockers.append(f"{rid}: 자료가 바뀌었습니다. 새 초안을 만드세요.")
            if source_review["decision"] != "approved":
                blockers.append(f"{rid}: 원문을 사람이 확인하고 승인해야 합니다.")
            sources.append({"record": record, "review": source_review,
                            "matches_draft": unchanged, "entity_hash": digest(record)})
        return {"draft": draft, "entity_hash": digest(draft), "review": review, "sources": sources,
                "ready_to_export": not blockers, "blockers": blockers,
                "notice": "이 상태는 사람이 입력한 검토 기록입니다. 자동 사실 인증이 아닙니다."}

    @atomic
    def export_draft(self, identifier):
        draft = self.get("draft", identifier)
        if self.latest_review("draft", identifier)["decision"] != "approved":
            raise ValueError("Draft human approval required")
        for rid in draft["evidence_ids"]:
            if digest(self.get("record", rid)) != draft["evidence_hashes"][rid]:
                raise ValueError("Evidence changed; create a new draft")
            if self.latest_review("record", rid)["decision"] != "approved":
                raise ValueError("Source human approval required")
        with self.connect() as db:
            self.audit(db, "approved_draft_exported", {"id": identifier})
        return {**draft, "status": "approved", "human_review": "human_submitted_approval",
                "notice": "사람이 입력한 원문·초안 승인을 확인한 내보내기입니다. 자동 사실 인증이 아닙니다."}

    @atomic
    def edit_draft(self, identifier, title, text, editor, note, expected_hash):
        old = self.get('draft', identifier)
        if digest(old) != expected_hash:
            raise ValueError('Draft changed; reload before editing')
        if not all(value.strip() for value in (title, text, editor, note)):
            raise ValueError('Title, text, editor and reason required')
        # Editing does not silently replace changed evidence with a new approval.
        for rid in old['evidence_ids']:
            if digest(self.get('record', rid)) != old['evidence_hashes'][rid]:
                raise ValueError('Evidence changed; create a new draft')
        updated = {**old, 'title': title.strip(), 'text': text.strip(),
                   'revision': old.get('revision', 1)+1, 'status': 'pending',
                   'edited_at': now()}
        with self.connect() as db:
            for version in (old, updated):
                db.execute('INSERT INTO draft_versions(draft_id,body,created_at) VALUES(?,?,?)',
                           (identifier, json.dumps(version, ensure_ascii=False), now()))
            db.execute('UPDATE drafts SET body=? WHERE id=?',
                       (json.dumps(updated, ensure_ascii=False), identifier))
            self.audit(db, 'draft_corrected', {'id': identifier, 'editor': editor.strip(),
                       'note': note.strip(), 'before_hash': digest(old), 'after_hash': digest(updated)})
        return self.draft_review_packet(identifier)

    @atomic
    def public_approved(self):
        articles = []
        for draft in self.list('draft'):
            packet = self.draft_review_packet(draft['id'])
            if not packet['ready_to_export']:
                continue
            articles.append({'id': draft['id'], 'title': draft['title'], 'text': draft['text'],
                'review_status': 'human_approved',
                'sources': [{'id': row['record']['id'], 'title': row['record']['title'],
                             'url': row['record']['url']} for row in packet['sources']]})
        return articles

    def status(self):
        records = self.list("record")
        charts = [r for r in records if r.get("metric_scope") == "chart_summary"]
        with self.connect() as db:
            counts = {t: db.execute("SELECT count(*) FROM "+t).fetchone()[0] for t in ["versions", "reviews", "audit", "jobs"]}
        return {"records": len(records), "team_records": sum(r.get("provenance", {}).get("type") == "team_sheet_snapshot" for r in records),
                "chart_summary_records": len(charts),
                "weekly_observations": sum(r.get("metric_scope") == "chart_observation" for r in records),
                "peak_non_null": sum(r.get("peak_position") is not None for r in charts),
                "weeks_non_null": sum(r.get("weeks_on_chart") is not None for r in charts),
                "candidates": len(self.list("candidate")), "drafts": len(self.list("draft")),
                "counts": counts, "source_scope": "saved_team_snapshot_not_independently_verified",
                "storage": "shared_postgres" if self.backend == "postgres" else "local_sqlite", "supabase_applied": False}

    def audit_log(self):
        with self.connect() as db:
            return [dict(r) for r in db.execute("SELECT * FROM audit ORDER BY id DESC LIMIT 100")]
