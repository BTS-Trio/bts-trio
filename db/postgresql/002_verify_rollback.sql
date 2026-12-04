-- 001 실행 후, 개발용 DB에서만 실행합니다.
-- 실제 팀 자료 대신 TEST_SQL_ 번호를 사용하고 마지막에 모두 ROLLBACK합니다.
-- ID 시퀀스에는 빈 번호가 생길 수 있습니다. 데이터 삭제 SQL은 없습니다.
BEGIN;
DO $$
DECLARE
    member_id bigint;
    can_export boolean;
    denied boolean := false;
    version_total integer;
BEGIN
    INSERT INTO bts_trio.team_members(handle, display_name, team_role)
    VALUES ('TEST_SQL_EDITOR', '검사용 가상 편집자', 'editor') RETURNING id INTO member_id;
    INSERT INTO bts_trio.records(id,title,kind,source_name,source_url,body)
    VALUES ('TEST_SQL_RECORD','검사용 가상 음악 자료','music','검사용 출처',
        'https://example.org/test-source','{"count":11}'::jsonb);
    INSERT INTO bts_trio.drafts(id,title,draft_text)
    VALUES ('TEST_SQL_DRAFT','검사용 초안','가정한 예시: 검사용 음악 목록.');
    INSERT INTO bts_trio.draft_sources(draft_id,record_id,record_revision)
    VALUES ('TEST_SQL_DRAFT','TEST_SQL_RECORD',1);

    SELECT ready_to_export INTO can_export FROM bts_trio.draft_review_status
    WHERE draft_id='TEST_SQL_DRAFT';
    IF can_export THEN RAISE EXCEPTION '실패: 승인 전 내보내기 허용'; END IF;

    BEGIN
        INSERT INTO bts_trio.reviews(record_id,record_revision,reviewer_id,decision,note)
        VALUES ('TEST_SQL_RECORD',1,member_id,'approved','구절 없는 승인 거부 검사');
    EXCEPTION WHEN check_violation THEN denied := true;
    END;
    IF NOT denied THEN RAISE EXCEPTION '실패: 원문 주소·구절 없는 승인 허용'; END IF;

    INSERT INTO bts_trio.reviews(record_id,record_revision,reviewer_id,decision,note,source_url,source_quote)
    VALUES ('TEST_SQL_RECORD',1,member_id,'approved','가상 검사 자료만 승인',
        'https://example.org/test-source','검사용 가상 구절');
    SELECT ready_to_export INTO can_export FROM bts_trio.draft_review_status
    WHERE draft_id='TEST_SQL_DRAFT';
    IF can_export THEN RAISE EXCEPTION '실패: 원문만 승인했는데 내보내기 허용'; END IF;

    INSERT INTO bts_trio.reviews(draft_id,reviewer_id,decision,note)
    VALUES ('TEST_SQL_DRAFT',member_id,'approved','가상 초안 승인');
    SELECT ready_to_export INTO can_export FROM bts_trio.draft_review_status
    WHERE draft_id='TEST_SQL_DRAFT';
    IF NOT can_export THEN RAISE EXCEPTION '실패: 두 승인 뒤에도 내보내기 차단'; END IF;

    INSERT INTO bts_trio.reviews(draft_id,reviewer_id,decision,note)
    VALUES ('TEST_SQL_DRAFT',member_id,'correction_requested','나중 수정 요청 검사');
    SELECT ready_to_export INTO can_export FROM bts_trio.draft_review_status
    WHERE draft_id='TEST_SQL_DRAFT';
    IF can_export THEN RAISE EXCEPTION '실패: 최신 수정 요청을 무시'; END IF;
    INSERT INTO bts_trio.reviews(draft_id,reviewer_id,decision,note)
    VALUES ('TEST_SQL_DRAFT',member_id,'approved','가상 초안 재승인');

    UPDATE bts_trio.records SET body=body WHERE id='TEST_SQL_RECORD';
    SELECT count(*) INTO version_total FROM bts_trio.record_versions WHERE record_id='TEST_SQL_RECORD';
    IF version_total <> 1 THEN RAISE EXCEPTION '실패: 동일 자료 중복 버전'; END IF;

    UPDATE bts_trio.records SET body='{"count":12}'::jsonb WHERE id='TEST_SQL_RECORD';
    SELECT ready_to_export INTO can_export FROM bts_trio.draft_review_status
    WHERE draft_id='TEST_SQL_DRAFT';
    IF can_export THEN RAISE EXCEPTION '실패: 자료 변경 뒤 옛 초안 내보내기 허용'; END IF;
    SELECT count(*) INTO version_total FROM bts_trio.record_versions WHERE record_id='TEST_SQL_RECORD';
    IF version_total <> 2 THEN RAISE EXCEPTION '실패: 변경 전 자료 보존 안 됨'; END IF;

    denied := false;
    BEGIN
        UPDATE bts_trio.drafts SET draft_text='승인 후 덮어쓰기' WHERE id='TEST_SQL_DRAFT';
    EXCEPTION WHEN raise_exception THEN denied := true;
    END;
    IF NOT denied THEN RAISE EXCEPTION '실패: 기존 초안 덮어쓰기 허용'; END IF;

    denied := false;
    BEGIN
        INSERT INTO bts_trio.draft_sources(draft_id,record_id,record_revision)
        VALUES ('TEST_SQL_DRAFT','TEST_SQL_RECORD',2);
    EXCEPTION WHEN raise_exception THEN denied := true;
    END;
    IF NOT denied THEN RAISE EXCEPTION '실패: 검토 시작 후 근거 추가 허용'; END IF;

    denied := false;
    BEGIN
        UPDATE bts_trio.reviews SET note='과거 검토 바꾸기' WHERE draft_id='TEST_SQL_DRAFT';
    EXCEPTION WHEN raise_exception THEN denied := true;
    END;
    IF NOT denied THEN RAISE EXCEPTION '실패: 과거 검토 수정 허용'; END IF;

    RAISE NOTICE 'PASS: 승인 제한·최신 판정·자료 변경·이력 보존 검사';
END;
$$;
ROLLBACK;

