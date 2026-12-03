# 작업 증빙자료 목록_2026-12-03_박찬흠

원본 Google Docs: https://docs.google.com/document/d/1kzC7C5sPguF3bdDMqFBm_KDUvd3qj8xLjI24LkchHIc

Drive 보관 폴더: https://drive.google.com/drive/folders/1gQDiTpb3p3anpPqzfkeILpn3YI0-_zNV

기록 기준: 2026-12-03, PR #1 머지 확인 이후. 원본 문서가 이후 갱신되면 이 Markdown은 해당 시점의 스냅샷입니다.

작업 증빙자료 목록
2026-12-03 | 박찬흠(흠) | BTS TRIO 프로젝트2
이 문서는 증빙의 위치와 의미를 정리한 목록이다. 없는 영상·캡처나 검증 완료 사실을 만들어 넣지 않는다.

핵심 증빙
커밋: https://github.com/BTS-Trio/bts-trio/commit/dbece39aae7e0317c7502e1ed142024993aaf868
PR #1: https://github.com/BTS-Trio/bts-trio/pull/1
업무별 진행 보고: https://github.com/BTS-Trio/bts-trio/blob/dbece39aae7e0317c7502e1ed142024993aaf868/docs/heum-project2-20261203.md
표준 자료 스냅샷: https://github.com/BTS-Trio/bts-trio/blob/dbece39aae7e0317c7502e1ed142024993aaf868/data/team/tae_standard_20261203.json
팀 원본 자료: https://docs.google.com/spreadsheets/d/1JDbWhe_ypfG1EAaK30NoKZ4GcTlHAMIXyHZ9MoI47Lo/edit
원본 업무표: https://drive.google.com/file/d/1M_GtSkM-WDmHbs3mv07Nk8E-tOfap5lv
Google Docs는 GitHub 원본 증거를 가리키는 링크를 포함한다. 이 링크를 넣었다고 각 파일 바이너리가 Drive에 별도 첨부된 것은 아니다.

검사·실행 파일 8개
01_test_results.txt: 탐사 11건 + 기존 웹 7건 검사 결과.
02_test_results.txt: 기존 Agent·LLM 9건 검사 결과.
03_python_compatibility.txt: Python 3.10 문법 파싱 결과와 실제 런타임 구분.
04_javascript_syntax.txt: JavaScript 문법 검사 결과.
05_pipeline_run.json: 저장된 팀 자료 재처리 실행 완료 기록. 실시간 외부 수집의 증거는 아니다.
06_local_status.json: 총 324건, 팀 자료 317건, 요약 41건, 후보 5건, 초안 1건, 사람 검토 0건.
07_unreviewed_draft.json: DRAFT-971961301e12. 미검토 규칙 템플릿 초안.
check_summary.json: 검사 실행 명령과 종료 코드.
공통 경로: https://github.com/BTS-Trio/bts-trio/tree/dbece39aae7e0317c7502e1ed142024993aaf868/docs/evidence/20261203-research

설계·코드 증빙
서버 API: server/research_api.py, server/main.py
저장·버전·검토 이력: server/research_core.py
검색: server/evidence_search.py
재처리·재시도: server/pipeline.py
모델 연결 틀: server/bert_adapter.py
개발 화면: public/heum-research.html
검사: server/test_research.py
Supabase 설계안: docs/supabase_research_draft.sql (실제 적용되지 않음)
모든 코드 링크의 기준 커밋은 위 커밋이다.

압축 자료
기존 생성 파일: BTS_TRIO_Heum_20261203_Source_and_Evidence.zip
로컬 경로: C:/Users/PC/Documents/ChatGPT/BTS_TRIO/submission-materials/20261203_Heum/BTS_TRIO_Heum_20261203_Source_and_Evidence.zip
이는 커밋 직전의 코드·검사 기록 스냅샷이며 런타임 DB·가상환경·API 키를 제외했다. 압축 무결성을 확인했다. Drive에 ZIP 자체를 업로드한 것은 아니다.
12월 2일 기존 제출 패키지는 별도 날짜 자료다. 새 회의 기록이나 오늘 뉴스 수집 성공 증거로 바꾸어 사용하지 않는다.

캡처·영상 확보 상태
오늘 새 탐사 작업실의 화면 동작은 확인했지만 새 캡처·녹화 파일을 만들지는 않았다.
사용자 제공 개발 순서·API 목록 이미지 2장은 계획 근거이며 실제 기능 실행 성공의 증거는 아니다.
새 첨부 업무분담(2).xlsx는 최초 읽기에 실패했으나 재확인에서 실제 첨부 파일 읽기에 성공했다. 흠 12개·공동 9개 업무와 완료 기준을 확인했다. 확인된 원본 크기는 14,212바이트이며 SHA-256은 b1c79b9a8bade745741e42c34d77d94bab2d38116ce67f428cfcfc149279e0b7이다.
오늘 기사 연결 후 확보할 캡처: 최신 기사 목록, 출처·발행일·갱신 시각, 빈 결과·수집 실패 표시, 중복 수집 검사, 초안 미승인 상태.
녹화가 필요하면 질문/수집 시작→결과→원문 링크→검토 상태 순서의 짧은 시연을 별도로 만든다. 과거 전체 작업을 녹화했다고 표현하지 않는다.

제출 전 확인
기사 원문·수치·날짜를 사람이 대조하고 사실과 해석을 구분한다.
API 키, 토큰, 개인정보가 문서·로그·캡처에 없는지 확인한다.
외부 기사·영상은 전체 복제 대신 출처 링크와 허용된 표시·임베드를 사용한다.
로그 통과가 외부 사실의 진실이나 BERT 모델 성능을 보증하지 않는다고 설명한다.


첨부 직접 확인 증빙 추가
실제 첨부 파일 BTS_TRIO_프로젝트2_업무분담(2).xlsx 읽기에 성공했다. 시트: 윤·태·흠·공동협업. 흠 업무 A6:I17의 12개, 공동협업 A6:I14의 9개를 확인했다. 원본 진행 상태는 21개 모두 미확인이다. 전체 Excel의 바이너리 동일성까지 Drive 사본과 비교한 것은 아니다. 엑셀 수식은 실행하지 않고 저장된 텍스트·값을 읽었다. 업무별 현재 구현/남은 작업/개발 순서는 회의록에 추가했다.

2026-12-03 추가 증빙: 일일 보관 및 통합
지정 Drive 폴더: https://drive.google.com/drive/folders/1gQDiTpb3p3anpPqzfkeILpn3YI0-_zNV
문서 3종을 이 폴더로 이동했으며 Google Docs와 Word DOCX를 함께 보관하도록 운영 방식을 변경했다. 증빙 목록의 GitHub 버전에는 원본 Docs 링크와 검수 로그를 기록한다. Word 원본은 Drive 보관을 사용한다.
PR #1 머지 결과: https://github.com/BTS-Trio/bts-trio/pull/1
main 머지 SHA: b253f867bf753cfc443733064ebb6c3fe9358413
통합 검수: 최신 main과 흠 브랜치 병합 트리에서 18건+9건 통과. 외부 원문 사실 검증이나 BERT 성능 평가를 대신하지 않는다.
일정: 매일 18:00 Asia/Seoul. 계정 연결·PC 접근이 불가능한 경우 해당 저장·검수 항목을 미확인으로 알린다.


