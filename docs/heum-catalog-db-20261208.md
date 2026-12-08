# 흠 차트와 수상 기록 DB 연결 작업

2026년 12월 8일 사용자 제공 윤 작업 설명 이미지를 기준으로 진행했다.

## 쉽게 말하면

태는 원문·날짜·근거 번호를 갖춘 자료를 정리한다. 흠은 공동 DB 저장과 조회 통로(API)를 준비한다. 윤은 그 통로를 차트·요약 카드·후보 목록·Proof Lab 화면에 연결한다. 화면에서 API를 사용한다는 것만으로 원문 수집과 DB 저장까지 자동인 것은 아니다.

## 코드로 확인한 흐름

- 코드: GitHub main → Render 빌드·배포 → 실행 중인 Python 서버와 웹 파일.
- 자료: 수집 프로그램 → 별도 DB 저장 프로그램 → GCP Cloud SQL PostgreSQL → Render Python 서버 → API → 웹 화면.
- 서버는 비공개 DATABASE_URL로 GCP에 접속한다. 비밀번호나 접속 주소를 브라우저에 전달하지 않는다.
- 뉴스·영상·음악 API에는 기존 GCP 우선 조회와 JSON 대체 코드가 있다.
- 주요 성과·공통 검색의 차트는 이번 수정 전 bts_song_catalog.json에서 읽었다.
- 현재 자동 수집 설정은 JSON을 갱신하고 흠 브랜치에 저장한다. GCP 자동 저장 단계는 없다.
- 기존 DB 조회에는 최대 60초 캐시가 있다. DB 수정이 모든 열린 화면에 즉시 전송되는 것은 아니다. 화면이 API를 다시 요청해야 하며, 해당 화면이 실제 DB API를 사용해야 한다.

## 오늘 만든 부분

기존 feat/heum-agent-history 브랜치의 미저장 변경이 없음을 확인하고 원격 흠 브랜치와 최신 main 7840f9d을 일반 merge로 통합했다. 원래 저장소의 main 작업 위치는 바꾸지 않았다. 별도 새 브랜치는 만들지 않았다.

server/catalog_database.py는 bts_trio.records의 chart·reference를 읽는다. 멤버 자료와 샘플은 제외하고 공개용 메타정보만 전달한다. DB에 같은 근거 ID가 있으면 공통 검색에서 파일보다 우선하며, 파일에만 있는 기록도 보존한다. 오류 시 JSON 자료로 대신 표시하고 실패 경고를 제공한다.

현재 자료 버전(revision)에 대한 최신 reviews 결정만 검토 상태로 전달한다. 저장된 body의 approved 표시나 오래된 자료 버전 승인은 현재 사람 승인으로 인정하지 않는다. 기사 초안·사람 원문 검수·최종 승인은 별도로 필요하다.

- GET /api/search/catalog: 기존 배열 응답 유지, DB 자료에 data_source·revision·updated_at·review_status 포함.
- GET /api/search/evidence/{id}: 같은 근거 ID로 DB 상세 조회.
- GET /api/search/catalog/status: database_state·data_source_counts·warnings 확인. checked_at은 조회 시각이며 수집 성공 시각이 아니다.

scripts/import_json_to_db.py에 명시 선택인 chart·award 저장 대상을 추가했다. 기존 기본 저장 범위는 유지했다. 파일에 있는 요약 차트 41개, 태가 추가한 주간 관측 15개, 그래미 조사 기록 3개로 합계 59개를 준비할 수 있음을 확인했다. 원문 사실 확인 완료나 사진 속 Dynamite 32주 전체 확보를 뜻하지 않는다. DB에는 아직 저장하지 않았다.

## 검사한 부분과 한계

Windows Python 3.13.17에서 관련 검사 75개 중 73개 통과, 실제 테스트 DB가 필요한 2개는 건너뛰었다. DB 우선순위, 같은 ID 상세 조회, 실패 시 파일 유지, 현재 버전 승인 조회 조건, 비공개 필드·오류 숨김, 기존 뉴스·영상·음악·검색·날짜 검사를 포함한다. Python 3.10 문법 검사와 git diff --check도 통과했다. Python 3.10.10 직접 실행은 미확인이다. 새 AI 제공자 호출은 하지 않았다.

실제 PC→GCP 접속은 OperationalError(connection_failed)로 실패했다. 원인은 이 결과만으로 확정하지 않는다. GCP 서버 장애나 비밀번호 오류로 단정하지 않는다. 네트워크 허용과 접속 설정 확인이 필요하다.

운영 /api/health는 HTTP 200과 status=ok로 응답했다. /api/db/status 및 새 status 주소 확인은 HTTP 401로 막혔다. 새 주소가 배포됐다는 뜻은 아니다. 현재 운영 GCP 연결·새 코드 배포·실제 웹 표현은 미확인이다. 인증을 해제하거나 우회하지 않았다.

## 실행 위치와 다음 작업

실행 위치: C:/workspace/bts-heum-current

```powershell
& 'C:/Users/PC/Documents/ChatGPT/BTS_TRIO/bts-trio-agent-work/.venv/Scripts/python.exe' -m unittest server.test_catalog_database server.test_search_execution server.test_database server.test_news server.test_videos server.test_music server.test_knowledge server.test_archive_dates -q
```

예상 결과: 이번 환경 기준 Ran 75 tests, OK (skipped=2).

DB 접속 허용과 올바른 접속 설정을 확인한 뒤 아래 명령으로 저장 전 비교를 한다. --apply가 없으면 DB에 저장하지 않는다. 다음 실제 저장은 미리보기와 사용자 승인 범위를 확인한 뒤 수행한다.

```powershell
& 'C:/Users/PC/Documents/ChatGPT/BTS_TRIO/bts-trio-agent-work/.venv/Scripts/python.exe' scripts/import_json_to_db.py --only chart,award
```

이어서 실제 DB 저장·버전/중복 확인, API 응답과 태의 ID 대조, 윤의 화면 연결, 원문 대조와 기사 초안 사람 승인을 확인한다. 완전 자동 DB 저장과 화면 자동 새로고침은 별도 미구현이다.

현재 결과는 로컬 구현·검사 완료, 실제 DB 연결 검증 미완료다. 이 문서는 로컬 검사 시점의 기록이다. 후속 GitHub 반영은 해당 PR 이력에서 확인한다. GCP 자동 저장 활성화와 실제 저장 검증은 별도이며 아직 완료로 표시하지 않는다. 업무분담표·윤과 태의 소스·서식·상태값은 변경하지 않았다. 기존 흠 브랜치에 있는 앞선 자동 수집 자료 변경 4개도 main과의 차이에 포함되므로 향후 PR 전에 별도로 확인해야 한다.
