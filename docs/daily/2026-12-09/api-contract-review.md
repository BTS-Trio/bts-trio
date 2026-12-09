# H-03·C-02 공통 DB·API 규격 후속 검수

2026-12-09. 기술 규격을 대조한 결과다. 팀원 최종 합의를 대신하지 않는다.

## 실제 코드와 운영 응답

`python -m scripts.check_api_contract --output <결과 폴더>`로 SQL 표 이름·자료 ID·요청 제한·오류·응답 구조31개 조건을 확인했다. 저장 자료741건과 임시 SQLite를 사용한 직접 함수 검사이며 실제 GCP 쓰기나 유료 AI 실행은 하지 않았다.

운영 웹은 읽기 전용으로 확인했다. `/openapi.json` 경로32개, 검색 question 1~300자와 mode extract/llm·기본 extract, 응답 answer/evidence 필수 규칙이 코드와 맞았다. `/api/db/status`는 connected=true, schema_tables=10, schema_ready=true였다. 이는 전체 DB 권한·마이그레이션 감사 결과가 아니다.

운영 `BTS-CHT-038`은 peak_position=1, 현재 주간 순위 값 없음, data_source=database, review_status=pending, human_review=pending이었다. 예시의 누락값을0이나 순위권 밖으로 바꾸지 않는다. 별도 승인 기사 게시가 원천자료의 승인 상태를 자동 변경하지 않는다는 점도 규격에 포함한다.

## 문서 명확화

- 검색 요청 기본값은 extract이며 llm은 명시적으로 선택하고 설정·접근 조건을 충족해야 한다.
- 레이더의 previous/current는 후보 각각의 내부 필드다. 최상위에 있는 값처럼 연결하지 않는다.
- 로컬 초안 생성 응답은 id/text/evidence_ids/evidence_hashes/status/generator 등을 가진 평면 객체다. draft 키로 감싼 응답이 아니다. 검토 상태는 status=pending이고, 정해진 형식의 초안은 generator=rule_template_not_llm이다.
- 검색 status=found는 검색 성공이지 사실 판정이 아니다. 저장 위치 data_source도 사실 검증 상태가 아니다.

## 팀 확인 항목

1. 공용 DB는 GCP PostgreSQL, 로컬 SQLite는 실험·검수용으로 구분한다.
2. 윤의 자료 ID를 태의 웹·DB와 흠의 검색·초안에서 동일하게 유지한다.
3. 날짜·출처 URL과 최고 순위·해당 주 순위·누락값을 구분한다.
4. 위 요청·응답 필드 이름과 상태를 그대로 연결한다.
5. 공용 웹 로그인, 로컬 전용 검수 API, 401/403/404/422 등 오류를 구분한다.
6. 원천자료 검토와 기사 게시 승인을 별도로 기록한다.

이6개를 윤·태·흠이 확인해야 H-03·C-02 최종 완료로 처리한다. 기술 검수만 끝난 현재는 검수 중이다.
