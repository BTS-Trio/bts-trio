# 흠·공동협업 구현 명세와 DB 설계

기준: 2026-12-09 · 현재 SQL 및 OpenAPI에서 확인한 구현 문서. 팀 최종 합의는 별도다.

## 프로젝트 흐름과 범위

공개 뉴스 제목·공식 영상 정보·음악 목록·차트·수상 근거를 수집하고, 자료 ID로 연결해 검색한다. 차트 변화 후보를 탐색하고 근거를 대조한 뒤 AI 요약과 검토용 기사 초안을 만든다. 수집된 자료와 AI 출력은 사람 검토를 대신하지 않는다.

핵심 탐사 질문 제안: “BTS 곡의 차트 변화는 어떤 공식 자료로 설명할 수 있고, 후보·수상 등 성과 표현은 원문과 일치하는가?” 이 문장은 팀 합의가 완료됐다는 기록이 아니다.

공익성 제안: 팬덤 관심을 수치·날짜·출처에 근거해 설명하고 후보와 수상, 누적 최고 순위와 특정 주 순위를 혼동하지 않게 한다. 수집 대상의 편중·기사 제목의 자극성·음악 저작권을 함께 점검한다.

## 실제 PostgreSQL 관계

SQL 원본: db/postgresql/001_bts_trio_schema.sql. 운영 DB는 GCP PostgreSQL이며 업무분담표의 초기 Supabase 명칭은 임의로 바꾸지 않았다.

```mermaid
erDiagram
    team_members ||--o{ records : creates
    records ||--|{ record_versions : versions
    drafts ||--o{ draft_sources : cites
    record_versions ||--o{ draft_sources : fixes_revision
    team_members ||--o{ drafts : creates
    team_members ||--o{ reviews : reviews
    record_versions ||--o{ reviews : evidence_review
    drafts ||--o{ reviews : draft_review
    candidates ||--o{ candidate_sources : links
    records ||--o{ candidate_sources : supports
```

| 표 | 기본키 | 역할 |
|---|---|---|
| team_members | id | 팀 역할 식별. 로그인 계정 자체가 아님 |
| records | id | 공통 자료·근거 ID, 현재 revision·hash |
| record_versions | record_id + revision | 바뀌기 전후 자료 버전 |
| drafts | id | 초안. generator로 생성 방식 구분 |
| draft_sources | draft_id + record_id | 초안이 사용한 근거 버전 고정 |
| reviews | id | 승인·반려·정정 요청을 새 행으로 기록 |
| candidates | id | 변화·자료 부족 등 탐사 후보 |
| candidate_sources | candidate_id + record_id | 후보와 원문 근거 연결 |
| jobs | id, dedupe_key 고유 | 작업 실행·재시도·요약 |
| audit_log | id | 변경 행위와 실행 주체 기록 |

근거가 수정되면 이전 승인·초안을 자동으로 새 근거 승인에 재사용하지 않는다. 승인에는 원문 URL·확인 내용이 필요하다. 준비된 SQL·격리 DB 검사가 운영 DB 전체 권한 감사 완료를 뜻하지 않는다.

## 핵심 API 계약

전체 경로32개와 요청·응답 형식: docs/daily/2026-12-09/api-openapi.json. 문서를 만드는 명령은 python -m scripts.check_heum_delivery 이다.

| 요청 | 입력 | 응답·오류 | 범위 |
|---|---|---|---|
| POST /api/search | question(1~300자), mode(extract/llm, 기본 extract) | answer, evidence, status, generated_by_llm, human_review | 통합 검색. status=found는 사실 검증 완료가 아님 |
| GET /api/search/evidence/{evidence_id} | 근거 ID | 근거·출처·검토 상태, 없으면404 | 저장 자료 상세 |
| GET /api/radar | 없음 | records(각 후보 안 previous/current), database_state, data_source_counts, warnings | DB/파일 출처는 후보별 data_source 및 집계로 구분 |
| GET /api/db/status | 없음 | connected, schema_ready | 운영 인증 필요 가능 |
| POST /api/research/sync | 없음 | import, candidates, status | 로컬 검토 작업실 |
| POST /api/research/verify | record_id, field, expected | match/mismatch/insufficient | 저장 자료 값 비교 |
| POST /api/research/drafts | evidence_ids(서로 다른 ID 1~8개) | id, text, evidence_ids, evidence_hashes, status=pending, generator | draft로 감싼 객체가 아닌 평면 응답. 템플릿 초안은 rule_template_not_llm |
| POST /api/research/reviews | entity_type/id, decision, reviewer, note, 원문 | review 또는422 | 실제 사람 승인만 기록 |
| GET /api/research/drafts/{id}/export | 초안 ID | 승인된 결과 또는422 | 자료·초안의 유효한 승인 모두 필요 |

연구용 API는 로컬 요청·동일 출처를 확인한다. 직접 함수 호출 검사는 HTTP 전송·실제 운영 로그인·계정별 권한 감사를 대신하지 않는다. 공동 규격의 팀 합의가 남아 있으므로 H-03·C-02는 검수 중으로 관리한다.

## 자동 수집과 실패 확인

오전9시·오후6시는 GitHub Actions의 자료 수집 예약이다. PC가 꺼져 있어도 GitHub에서 실행되며 오후 문서 작성 예약과 다르다. 정각 예약은 정확한 실행 시각을 보장하지 않는다. 자료가 새로 저장됐다는 사실과 schedule 이벤트가 실제 실행됐다는 사실도 구분한다.

기존 실제 DB 저장 기록: 실행#11 393개, #12 404개, 수동#13 429개 비교 및 재조회 일치. 각 실행의 비교 대상이며 DB 전체 수나 사실 검증 완료 수가 아니다. 오전9시 예약 누락 원인은 미확정이다.

새 확인 명령: python -m scripts.check_collection_freshness --output docs/daily/2026-12-09/collection-freshness.json

이 명령은 저장 자료 시각을 읽어 fresh/within_grace/stale/unknown_timestamp를 구분한다. 알림 발송·재수집·예약 변경은 수행하지 않는다. 다음 실제 예약 실행은 GitHub 이벤트와 DB 저장 로그를 함께 확인해야 한다.
