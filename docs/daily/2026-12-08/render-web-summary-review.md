# Render 웹 AI 요약 실제 검사

2026-12-08 한국 시간. 사용자가 윤님의 키를 Render에 직접 등록하고 배포한 뒤, 후속 검사를 요청했다. 비밀 키 값·잔액·카드 정보는 읽거나 기록하지 않았다.

- 실제 웹 설정 응답: `available=true`, `reason=ready`. 이것만으로 AI 응답 성공을 판단하지 않았다.
- 실제 웹 `G-02` 검색: 결과 1건, 전체 검색 대상 684건. G-02는 공동 DB 자료로 표시됐다.
- 실제 AI 요약 버튼 실행과 [다운로드한 결과](render-summary-check.json): `generated_by_llm=true`, `citation_ids_checked=true`, `summary_cached=false`. 사람 검토는 `pending`이다.
- 실제 DB 상태 응답: `connected=true`, `schema_ready=true`, 표 10개. 이 확인이 모든 자료의 보존·검증을 뜻하지는 않는다.

## 발견한 문제와 수정

첫 답변은 Butter의 후보·미수상을 구분했지만, 부문명이 없다고 덧붙였다. 검색 자료에는 제64회 그래미·Best Pop Duo/Group Performance가 있었다. AI로 전달하는 제한된 항목에서 category가 빠진 것이 원인이었다.

분류·부문(category), 자료 종류(kind), 사건 날짜(event_date), 사람 검토 상태(human_review)를 기존 제한 목록에 포함했다. 앞 12개·필드별 1200자 제한을 유지하며 임의의 내부 필드는 전달하지 않는다. 실제 인증 경로의 모의 공급자 검사에서 부문·날짜·검토 상태 전달과 비공개 메모 제외를 확인한다. 모의 검사는 실제 OpenAI 호출과 구분한다.

최신 main의 팀 자료 추가로 기존 검사에 고정된 자료 수 7개가 16개와 달라졌다. 자료를 삭제하지 않고, 저장소의 두 근거 파일에 있는 실제 ID 집합과 API 결과를 비교하도록 해당 검사를 수정했다.

이 커밋 준비 시점에 수정 후 운영 재배포·재요약은 아직 확인 전이다. 실제 최종 결과는 [같은 날짜 결과 보고서](https://docs.google.com/document/d/16pCNyLlXN9xbUu-I4gQPF0384gxJAHwD0oUb4oWomHA/edit)에 갱신한다. 새 요약의 기사 자동 게시·사람 승인·운영 DB 쓰기는 수행하지 않는다.

## 확인 위치

- [AI 검색에서 G-02 조회](https://bts-trio-preview.onrender.com/#search?q=G-02) 후 `AI로 요약하기`.
- [사용자가 앞서 승인한 기사](https://bts-trio-preview.onrender.com/#reports?tab=approved)는 별도 기록이다. 이번 새 요약을 승인한 것으로 확대하지 않는다.
- 시험 호출도 API 사용량에 포함될 수 있다. 실제 청구액·키 소유 조직·지출 한도는 이번 검사에서 확인하지 않았다.
