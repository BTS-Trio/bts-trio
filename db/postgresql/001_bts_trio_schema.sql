-- BTS_TRIO 프로젝트2 공동 DB, PostgreSQL 15 이상용
-- 실행 대상: 관리자가 미리 만든 비어 있는 개발 DB.
-- 기존 public 표와 SQLite 파일은 건드리지 않습니다.
-- 이미 같은 구조가 있으면 오류와 함께 전체 작업이 취소됩니다.
-- API 키, 비밀번호, 기사 전문, 가사는 이 스크립트에 넣지 않습니다.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE SCHEMA IF NOT EXISTS bts_trio;
REVOKE ALL ON SCHEMA bts_trio FROM PUBLIC;

-- 팀원 표는 확인자 식별용이며 로그인/인증 기능을 대신하지 않습니다.
CREATE TABLE bts_trio.team_members (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    handle text NOT NULL UNIQUE CHECK (btrim(handle) <> ''),
    display_name text NOT NULL CHECK (btrim(display_name) <> ''),
    team_role text NOT NULL CHECK (team_role IN ('collector','engineer','editor')),
    active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT current_timestamp
);

-- 자료의 현재 값. body는 출처·제목·날짜·짧은 기록 등 구조화된 자료입니다.
CREATE TABLE bts_trio.records (
    id text PRIMARY KEY CHECK (btrim(id) <> ''),
    title text NOT NULL CHECK (btrim(title) <> ''),
    kind text NOT NULL CHECK (kind IN ('news','video','music','chart','reference')),
    source_name text NOT NULL CHECK (btrim(source_name) <> ''),
    source_url text NOT NULL CHECK (source_url ~ '^https?://[^/[:space:]]+'),
    body jsonb NOT NULL CHECK (jsonb_typeof(body) = 'object'),
    revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
    content_hash text NOT NULL CHECK (content_hash ~ '^[0-9a-f]{64}$'),
    created_by bigint REFERENCES bts_trio.team_members(id),
    created_at timestamptz NOT NULL DEFAULT current_timestamp,
    updated_at timestamptz NOT NULL DEFAULT current_timestamp
);

-- 자료가 바뀌기 전의 값도 보존합니다.
CREATE TABLE bts_trio.record_versions (
    record_id text NOT NULL REFERENCES bts_trio.records(id),
    revision integer NOT NULL CHECK (revision > 0),
    snapshot jsonb NOT NULL CHECK (jsonb_typeof(snapshot) = 'object'),
    content_hash text NOT NULL CHECK (content_hash ~ '^[0-9a-f]{64}$'),
    saved_at timestamptz NOT NULL DEFAULT current_timestamp,
    PRIMARY KEY (record_id, revision)
);

-- 초안은 수정하지 않고, 고칠 때 새 번호로 만듭니다.
CREATE TABLE bts_trio.drafts (
    id text PRIMARY KEY CHECK (btrim(id) <> ''),
    title text NOT NULL CHECK (btrim(title) <> ''),
    draft_text text NOT NULL CHECK (btrim(draft_text) <> ''),
    generator text NOT NULL DEFAULT 'rule_template_not_llm'
        CHECK (generator IN ('rule_template_not_llm','llm','human')),
    supersedes_id text REFERENCES bts_trio.drafts(id),
    created_by bigint REFERENCES bts_trio.team_members(id),
    created_at timestamptz NOT NULL DEFAULT current_timestamp,
    CHECK (supersedes_id IS NULL OR supersedes_id <> id)
);

-- 초안이 어느 버전의 근거를 썼는지 고정합니다.
CREATE TABLE bts_trio.draft_sources (
    draft_id text NOT NULL REFERENCES bts_trio.drafts(id),
    record_id text NOT NULL,
    record_revision integer NOT NULL,
    PRIMARY KEY (draft_id, record_id),
    FOREIGN KEY (record_id, record_revision)
        REFERENCES bts_trio.record_versions(record_id, revision)
);

-- 원문과 초안은 서로 다른 대상입니다. 이전 판정을 덮어쓰지 않습니다.
CREATE TABLE bts_trio.reviews (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    record_id text,
    record_revision integer,
    draft_id text REFERENCES bts_trio.drafts(id),
    reviewer_id bigint NOT NULL REFERENCES bts_trio.team_members(id),
    decision text NOT NULL CHECK (decision IN ('approved','correction_requested','rejected')),
    note text NOT NULL CHECK (btrim(note) <> ''),
    source_url text,
    source_quote text,
    created_at timestamptz NOT NULL DEFAULT current_timestamp,
    db_actor text NOT NULL DEFAULT session_user,
    FOREIGN KEY (record_id, record_revision)
        REFERENCES bts_trio.record_versions(record_id, revision),
    CHECK (
        (record_id IS NOT NULL AND record_revision IS NOT NULL AND draft_id IS NULL)
        OR (record_id IS NULL AND record_revision IS NULL AND draft_id IS NOT NULL)
    ),
    CHECK (
        decision <> 'approved' OR record_id IS NULL
        OR (
            source_url IS NOT NULL AND source_url ~ '^https?://[^/[:space:]]+'
            AND source_quote IS NOT NULL AND btrim(source_quote) <> ''
        )
    )
);

CREATE TABLE bts_trio.candidates (
    id text PRIMARY KEY CHECK (btrim(id) <> ''),
    title text NOT NULL CHECK (btrim(title) <> ''),
    reason text NOT NULL CHECK (btrim(reason) <> ''),
    status text NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending','investigating','resolved','dismissed')),
    body jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(body) = 'object'),
    created_at timestamptz NOT NULL DEFAULT current_timestamp
);

CREATE TABLE bts_trio.candidate_sources (
    candidate_id text NOT NULL REFERENCES bts_trio.candidates(id),
    record_id text NOT NULL REFERENCES bts_trio.records(id),
    PRIMARY KEY (candidate_id, record_id)
);

CREATE TABLE bts_trio.jobs (
    id text PRIMARY KEY CHECK (btrim(id) <> ''),
    job_type text NOT NULL CHECK (btrim(job_type) <> ''),
    dedupe_key text NOT NULL UNIQUE CHECK (btrim(dedupe_key) <> ''),
    status text NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending','running','succeeded','failed','skipped')),
    attempt integer NOT NULL DEFAULT 0 CHECK (attempt >= 0),
    started_at timestamptz,
    finished_at timestamptz,
    summary jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(summary) = 'object'),
    created_at timestamptz NOT NULL DEFAULT current_timestamp,
    CHECK (finished_at IS NULL OR (started_at IS NOT NULL AND finished_at >= started_at))
);

CREATE TABLE bts_trio.audit_log (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    event text NOT NULL,
    entity_table text NOT NULL,
    entity_id text NOT NULL,
    db_actor text NOT NULL DEFAULT session_user,
    created_at timestamptz NOT NULL DEFAULT current_timestamp
);

-- URL 모양 검사는 외부 사이트 내용이나 사실 여부를 검사하지 않습니다.
-- 아래 해시는 자료 변경 감지용이며 사실 인증용이 아닙니다.
CREATE FUNCTION bts_trio.prepare_record() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, bts_trio AS $$
DECLARE
    payload jsonb;
BEGIN
    IF TG_OP = 'UPDATE' AND (NEW.id IS DISTINCT FROM OLD.id
        OR NEW.created_by IS DISTINCT FROM OLD.created_by
        OR NEW.created_at IS DISTINCT FROM OLD.created_at) THEN
        RAISE EXCEPTION '자료 번호와 최초 작성 정보는 변경할 수 없습니다.';
    END IF;
    payload := jsonb_build_object('id', NEW.id, 'title', NEW.title, 'kind', NEW.kind,
        'source_name', NEW.source_name, 'source_url', NEW.source_url, 'body', NEW.body);
    NEW.content_hash := encode(sha256(convert_to(payload::text, 'UTF8')), 'hex');
    IF TG_OP = 'INSERT' THEN
        NEW.revision := 1;
    ELSE
        IF NEW.content_hash = OLD.content_hash THEN
            RETURN NULL; -- 같은 자료 재입력은 중복 버전으로 만들지 않습니다.
        END IF;
        NEW.revision := OLD.revision + 1;
    END IF;
    NEW.updated_at := clock_timestamp();
    RETURN NEW;
END;
$$;

CREATE FUNCTION bts_trio.save_record_version() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, bts_trio AS $$
BEGIN
    INSERT INTO bts_trio.record_versions(record_id, revision, snapshot, content_hash)
    VALUES (NEW.id, NEW.revision, to_jsonb(NEW), NEW.content_hash);
    INSERT INTO bts_trio.audit_log(event, entity_table, entity_id)
    VALUES (lower(TG_OP), 'records', NEW.id);
    RETURN NEW;
END;
$$;

CREATE TRIGGER records_prepare BEFORE INSERT OR UPDATE ON bts_trio.records
FOR EACH ROW EXECUTE FUNCTION bts_trio.prepare_record();
CREATE TRIGGER records_snapshot AFTER INSERT OR UPDATE ON bts_trio.records
FOR EACH ROW EXECUTE FUNCTION bts_trio.save_record_version();

CREATE FUNCTION bts_trio.block_history_change() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, bts_trio AS $$
BEGIN
    RAISE EXCEPTION '기존 기록은 수정·삭제하지 않습니다. 새 자료·초안·검토 기록을 추가하세요.';
END;
$$;

CREATE TRIGGER versions_immutable BEFORE UPDATE OR DELETE ON bts_trio.record_versions
FOR EACH ROW EXECUTE FUNCTION bts_trio.block_history_change();
CREATE TRIGGER drafts_immutable BEFORE UPDATE OR DELETE ON bts_trio.drafts
FOR EACH ROW EXECUTE FUNCTION bts_trio.block_history_change();
CREATE TRIGGER bindings_immutable BEFORE UPDATE OR DELETE ON bts_trio.draft_sources
FOR EACH ROW EXECUTE FUNCTION bts_trio.block_history_change();
CREATE TRIGGER reviews_immutable BEFORE UPDATE OR DELETE ON bts_trio.reviews
FOR EACH ROW EXECUTE FUNCTION bts_trio.block_history_change();
CREATE TRIGGER audit_immutable BEFORE UPDATE OR DELETE ON bts_trio.audit_log
FOR EACH ROW EXECUTE FUNCTION bts_trio.block_history_change();

-- 같은 초안의 근거 추가와 초안 검토를 직렬화해 승인 후 근거가 바뀌지 않게 합니다.
CREATE FUNCTION bts_trio.lock_draft_binding() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, bts_trio AS $$
BEGIN
    PERFORM 1 FROM bts_trio.drafts WHERE id = NEW.draft_id FOR UPDATE;
    IF EXISTS (SELECT 1 FROM bts_trio.reviews WHERE draft_id = NEW.draft_id) THEN
        RAISE EXCEPTION '검토가 시작된 초안에는 근거를 추가할 수 없습니다. 새 초안을 만드세요.';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER binding_before_insert BEFORE INSERT ON bts_trio.draft_sources
FOR EACH ROW EXECUTE FUNCTION bts_trio.lock_draft_binding();

CREATE FUNCTION bts_trio.validate_review() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, bts_trio AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM bts_trio.team_members WHERE id = NEW.reviewer_id AND active) THEN
        RAISE EXCEPTION '활성 팀원만 검토자로 기록할 수 있습니다.';
    END IF;
    NEW.db_actor := session_user;
    IF NEW.draft_id IS NOT NULL THEN
        PERFORM 1 FROM bts_trio.drafts WHERE id = NEW.draft_id FOR UPDATE;
        IF NOT EXISTS (SELECT 1 FROM bts_trio.draft_sources WHERE draft_id = NEW.draft_id) THEN
            RAISE EXCEPTION '근거가 없는 초안은 검토할 수 없습니다.';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER review_before_insert BEFORE INSERT ON bts_trio.reviews
FOR EACH ROW EXECUTE FUNCTION bts_trio.validate_review();

CREATE FUNCTION bts_trio.log_review() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, bts_trio AS $$
BEGIN
    INSERT INTO bts_trio.audit_log(event, entity_table, entity_id)
    VALUES ('human_review_submitted', 'reviews', NEW.id::text);
    RETURN NEW;
END;
$$;
CREATE TRIGGER review_after_insert AFTER INSERT ON bts_trio.reviews
FOR EACH ROW EXECUTE FUNCTION bts_trio.log_review();

CREATE INDEX records_kind_idx ON bts_trio.records(kind);
CREATE INDEX records_body_idx ON bts_trio.records USING gin(body);
CREATE INDEX sources_record_idx ON bts_trio.draft_sources(record_id, record_revision);
CREATE INDEX review_record_latest_idx ON bts_trio.reviews(record_id, record_revision, id DESC)
    WHERE record_id IS NOT NULL;
CREATE INDEX review_draft_latest_idx ON bts_trio.reviews(draft_id, id DESC)
    WHERE draft_id IS NOT NULL;
CREATE INDEX jobs_status_idx ON bts_trio.jobs(status, created_at);

-- 현재 승인 조건을 계산합니다. 나중 수정 요청이 들어오면 승인은 취소됩니다.
CREATE VIEW bts_trio.draft_review_status AS
SELECT d.id AS draft_id,
    coalesce(dr.decision, 'pending') AS draft_decision,
    (SELECT count(*) FROM bts_trio.draft_sources s WHERE s.draft_id = d.id) AS source_count,
    (
        coalesce(dr.decision = 'approved', false)
        AND EXISTS (SELECT 1 FROM bts_trio.draft_sources s WHERE s.draft_id = d.id)
        AND NOT EXISTS (
            SELECT 1 FROM bts_trio.draft_sources s
            JOIN bts_trio.records r ON r.id = s.record_id
            LEFT JOIN LATERAL (
                SELECT rv.decision FROM bts_trio.reviews rv
                WHERE rv.record_id = s.record_id AND rv.record_revision = s.record_revision
                ORDER BY rv.id DESC LIMIT 1
            ) sr ON true
            WHERE s.draft_id = d.id
                AND (r.revision <> s.record_revision
                    OR sr.decision IS DISTINCT FROM 'approved')
        )
    ) AS ready_to_export
FROM bts_trio.drafts d
LEFT JOIN LATERAL (
    SELECT rv.decision FROM bts_trio.reviews rv
    WHERE rv.draft_id = d.id ORDER BY rv.id DESC LIMIT 1
) dr ON true;

-- 프로그램은 이 결과를 통해서만 '검토 완료본'을 내보내도록 연결해야 합니다.
CREATE VIEW bts_trio.exportable_drafts AS
SELECT d.* FROM bts_trio.drafts d
JOIN bts_trio.draft_review_status s ON s.draft_id = d.id
WHERE s.ready_to_export;

COMMENT ON SCHEMA bts_trio IS 'BTS_TRIO 공동 자료·초안·사람 검토. 자동 사실 인증이 아닙니다.';
COMMENT ON VIEW bts_trio.exportable_drafts IS
'승인된 현재 근거와 초안만 조회합니다. 애플리케이션의 인증·다운로드 경로 연결은 별도입니다.';
COMMENT ON COLUMN bts_trio.records.content_hash IS
'PostgreSQL jsonb 표기로 계산한 SHA-256. 기존 Python JSON 해시와 형식이 다릅니다.';
COMMENT ON TABLE bts_trio.reviews IS
'서버가 로그인한 팀원을 확인해 reviewer_id를 넣어야 합니다. 이름 입력만으로 인증되지 않습니다.';

-- 기본 공개 권한은 차단합니다. 관리자에게서 별도 권한을 받은 계정만 사용합니다.
REVOKE ALL ON ALL TABLES IN SCHEMA bts_trio FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA bts_trio FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA bts_trio FROM PUBLIC;
COMMIT;

