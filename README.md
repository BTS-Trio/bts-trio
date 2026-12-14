# BTS TRIO · BTS Data Galaxy

**BTS의 음악·활동 기록을 검색하고, AI 답변에 쓰인 근거를 원문까지 확인하는 RAG 기반 웹서비스입니다.**

차트, 수상, 공식 영상, 보도 자료처럼 여러 곳에 흩어진 기록을 한곳에서 찾고 비교할 수 있도록 만들었습니다. BTS를 사례로, 기획자·리서처·분석자가 자료를 다시 찾고 인용할 수 있는 공동 탐색 환경을 구현했습니다.

[서비스 열기](https://bts-trio-640337869216.asia-northeast3.run.app/) · [빠른 데모](#빠른-데모) · [화면설계서](#화면설계서) · [Windows에서 실행하기](#windows에서-실행하기)

[![BTS Data Galaxy 홈. 검색, 데이터 갤럭시, 근거 검증 영역에 1~3번 표시](docs/screenshots/readme/s01-home.jpg)](https://bts-trio-640337869216.asia-northeast3.run.app/#home)

*S01 홈 · ① 질문 검색 ② 데이터 갤럭시 ③ 근거 검증 · 2026-12-14 Cloud Run 화면*

## 빠른 데모

1. [AI 검색](https://bts-trio-640337869216.asia-northeast3.run.app/#search?q=Butter)에서 **Butter**를 검색합니다. 결과 카드의 자료 ID와 출처를 확인합니다. AI 요약은 접근 권한이 있는 환경에서 실행할 수 있습니다.
2. [Proof Lab](https://bts-trio-640337869216.asia-northeast3.run.app/#proof?q=G-02)에서 **G-02**를 열어 그래미 후보 기록과 Recording Academy 원문을 확인합니다.
3. [AI 탐사 레이더](https://bts-trio-640337869216.asia-northeast3.run.app/#radar)에서 관심 노드를 선택합니다. 관련 자료와 연결 이유를 읽고, 차트 변동 후보에서는 비교 주차와 순위를 확인합니다.

## 기획서

| 이용자 | 필요한 작업 | 서비스에서 할 수 있는 일 |
| --- | --- | --- |
| 자료 탐색자 | 음악과 활동 기록을 주제별로 찾기 | AI 검색과 데이터 갤럭시에서 자료를 좁혀 보기 |
| 기획자·리서처 | 인용에 쓸 기록과 출처 대조하기 | 답변의 근거 ID로 Proof Lab을 열고 원문까지 확인하기 |
| 데이터 분석자 | 기록의 관계와 시점별 변동 살펴보기 | 탐사 레이더와 기간별 차트에서 비교 자료 확인하기 |

RAG는 관련 자료를 먼저 검색한 뒤, 찾은 근거를 AI 요약에 사용합니다. 답변의 인용 ID는 자료 상세와 연결됩니다. 레이더에서 발견한 관계와 차트 변동은 탐사 후보로 읽고, 자료 저장·AI 생성·사람 검토 상태는 각각 확인합니다.

## 요구사항 정의서

| ID | 화면 | 요구사항과 확인 기준 |
| --- | --- | --- |
| FR-01 | S01·S02 | 질문·별칭·근거 ID로 자료를 찾고, 일치 자료가 없으면 빈 결과 안내를 확인합니다. |
| FR-02 | S02·S03 | 답변의 인용을 선택하면 같은 ID의 자료가 열리고 출처 원문으로 이동합니다. |
| FR-03 | S04·S03 | 레이더에서 노드와 관계를 탐색하고, 차트 후보의 비교 주차·순위·근거를 확인합니다. |
| FR-04 | S05·S06·S07 | 주요 성과·글로벌 영향력·활동 타임라인에서 기간·분류 등 화면별 조건을 적용합니다. |
| FR-05 | S08 | 선택한 앨범의 수록곡을 확인하고, 영상이 연결된 곡을 ERA WINDOW에서 엽니다. |
| FR-06 | S08 | ERA WINDOW를 닫고 같은 탭의 메뉴를 이동한 뒤 미니 플레이어에서 재생을 이어갑니다. |
| FR-07 | S09·S10·S11 | 멤버·활동·보도 자료를 탐색하고, 보도 화면에서 수집 자료와 검토된 게시물을 확인합니다. |
| FR-08 | S02·S03 | 예약 수집·저장에 성공한 자료를 공통 ID로 검색하고 근거 상세에서 재조회합니다. |
| FR-09 | 공통·S12~S14 | 작은 화면에서도 주요 메뉴에 접근하고, Esc로 열린 하위 메뉴를 닫을 수 있습니다. |
| FR-10 | S14 | 현재 브라우저의 검색 기록을 조회하고 삭제합니다. |
| NFR-01~04 | 공통 | 근거 ID·출처 추적, 빈 상태·연결 오류 안내, 서버의 비밀값 관리, 배포 버전 추적을 확인합니다. |

## WBS

발표기획서의 계획 기간은 **2026-12-02~12-10**입니다.

| 단계 | 주요 작업 | 담당 |
| --- | --- | --- |
| 기획 | 문제 정의, 범위와 확인 기준 합의 | 공동 |
| 설계 | 화면·사용자 흐름, DB·API 계약 설계 | 윤·흠 |
| 자료 준비 | 출처 수집, 정규화, 차트 비교 근거 구성 | 태·흠 |
| 구현·연동 | 웹·시각화, 검색·근거 연결, DB와 자동화 | 윤·태·흠 |
| 검수·발표 | 대표 사용자 흐름 확인, 문서·발표자료 정리 | 공동 |

## 화면설계서

홈·검색·레이더는 **2026-12-14 Cloud Run** 캡처를 사용했습니다. Proof Lab과 ERA WINDOW는 저장소에 남아 있는 **2026-12-09 Render** 캡처입니다.

| ID | 화면 | 주요 조작 |
| --- | --- | --- |
| S01 | [홈](https://bts-trio-640337869216.asia-northeast3.run.app/#home) | 검색·주제 노드·근거 검증으로 이동 |
| S02 | [AI 검색](https://bts-trio-640337869216.asia-northeast3.run.app/#search?q=Butter) | 관련 자료 조회, AI 요약, 답변의 인용 ID 확인 |
| S03 | [Proof Lab](https://bts-trio-640337869216.asia-northeast3.run.app/#proof?q=G-02) | 근거 ID·출처 대조, 원문 열기 |
| S04 | [AI 탐사 레이더](https://bts-trio-640337869216.asia-northeast3.run.app/#radar) | 노드·연결 선택, 관계와 비교 근거 확인 |
| S05~S07 | [주요 성과](docs/screenshots/05-achievements.jpg) · [글로벌 영향력](docs/screenshots/06-impact.jpg) · [활동 타임라인](docs/screenshots/07-timeline.jpg) | 주간 순위·수상, 영향력 자료, 활동을 조건별 탐색 |
| S08 | [앨범·음악](https://bts-trio-640337869216.asia-northeast3.run.app/#music) | 앨범·수록곡 조회, ERA WINDOW와 미니 플레이어 이용 |
| S09~S11 | [멤버 정보](docs/screenshots/09-members.jpg) · [아카이브](docs/screenshots/10-archive.jpg) · [보도·분석 리포트](docs/screenshots/11-reports.jpg) | 멤버별 기록, 공연·활동 콘텐츠, 보도 자료와 리포트 열기 |
| S12~S14 | [프로젝트 소개](docs/screenshots/12-about.jpg) · [데이터 & 출처](docs/screenshots/13-sources.jpg) · [설정](docs/screenshots/14-settings.jpg) | 이용 범위·출처 확인, 브라우저 검색 기록 관리 |

### S02 → S03 검색과 근거 확인

![S02 검색 화면의 검색창, 결과, 근거 패널에 번호 표시](docs/screenshots/readme/s02-search.jpg)

*S02 AI 검색 · ① 검색어 입력 ② 검색 결과 ③ 근거 패널*

![S03 Proof Lab의 자료 ID, 출처, 원문 열기 버튼에 번호 표시](docs/screenshots/readme/s03-proof.jpg)

*S03 Proof Lab · ① 자료 ID ② 출처·확인일 ③ 출처 원문 열기*

### S04 자료 관계 탐색

![S04 레이더의 검색, 관계망, 선택 정보에 번호 표시](docs/screenshots/readme/s04-radar.jpg)

*S04 AI 탐사 레이더 · ① 검색·분류 ② 자료 관계망 ③ 선택한 항목의 상세 정보*

### S08 ERA WINDOW

![S08 ERA WINDOW의 앨범 풍경, 재생 조작, 공식 영상에 번호 표시](docs/screenshots/readme/s08-era-window.jpg)

*S08 ERA WINDOW · ① 앨범 풍경 ② 곡 선택·재생 조작 ③ 공식 영상. [미니 플레이어 캡처](docs/screenshots/08b-mini-player.jpg)*

## 시스템 아키텍처

![React·Vite 및 FastAPI를 제공하는 Cloud Run, Cloud SQL, Cloud Build 배포와 Actions 수집 경로](docs/screenshots/readme/architecture.png)

- **웹과 API** — React 화면을 Vite로 빌드하고 FastAPI가 화면과 API를 함께 제공합니다. 검색과 근거 조회는 GCP Cloud SQL PostgreSQL의 자료와 저장소 등록 파일을 사용합니다.
- **배포** — 2026-12-14 이전 기록 기준, GitHub `main`의 변경을 Cloud Build가 받아 Docker 이미지로 빌드하고 Cloud Run에 배포합니다. 발표기획서의 Render 구성은 이전 검수 환경입니다.
- **자료 갱신** — GitHub Actions에서 뉴스·영상·음악 수집을 09:07·18:07 KST에 예약합니다. 수집 결과를 정규화하고 중복을 확인한 뒤, 인증과 저장 설정이 갖춰진 실행에서 공동 DB에 저장하고 재조회합니다. 글로벌 영향력은 별도 워크플로의 활성화 조건을 따릅니다. [자료 수집](.github/workflows/update_news.yml) · [글로벌 영향력](.github/workflows/update_impact.yml)

## ERD

![PostgreSQL 10개 테이블의 주요 외래키 관계와 작업·감사 기록](docs/screenshots/readme/erd.png)

| 영역 | 테이블 | 저장 내용 |
| --- | --- | --- |
| 공동 자료 | `records`, `record_versions` | 자료 ID·출처·현재 내용과 수정 이력 |
| 탐사 | `candidates`, `candidate_sources` | 탐사 후보와 연결 근거 |
| 검토 | `team_members`, `drafts`, `draft_sources`, `reviews` | 담당자, 작업 문서, 사용한 근거 버전, 사람의 검토 결과 |
| 운영 | `jobs`, `audit_log` | 자동화 작업·재시도와 변경 기록 |

[PostgreSQL DDL](db/postgresql/001_bts_trio_schema.sql) · [DB 설계와 API 계약](docs/heum-delivery-contract.md)

## API 명세서

| 메서드 | 경로 | 용도 |
| --- | --- | --- |
| GET | `/api/health` | 서비스 상태 확인 |
| POST | `/api/search` | 질문에 맞는 답변과 근거 조회 |
| GET | `/api/search/catalog` | 검색 자료 목록 조회 |
| GET | `/api/search/evidence/{evidence_id}` | 공통 ID로 근거 상세 조회 |
| GET | `/api/radar` | 레이더 노드·관계 자료 조회 |
| GET | `/api/music` · `/api/videos` | 음악·영상 목록 조회 |

`POST /api/search` 요청 예시

```json
{"question":"Butter","mode":"extract"}
```

응답의 답변 텍스트와 근거 목록에서 자료 ID·제목·출처를 확인할 수 있습니다. [OpenAPI 명세](docs/daily/2026-12-09/api-openapi.json)

## 팀 협업과 데이터 공유

| 역할 | 담당 범위 |
| --- | --- |
| 윤 | 웹서비스·인터랙티브 시각화, 사용자 화면과 기능 연동 |
| 태 | 데이터 탐사·분석, 차트 비교와 출처 정리 |
| 흠 | AI 엔진, 공통 DB, 자동 수집·운영 구조 |

VS Code에서 작업하고 GitHub의 개인 브랜치와 PR로 변경사항을 검토합니다. 승인된 변경은 `main`에 병합합니다. 팀은 GCP Cloud SQL의 공통 자료 ID로 같은 기록을 확인합니다. Supabase는 기존 등록 근거 연동 이력이 있으며, 현재 공동 운영 DB는 GCP Cloud SQL입니다. [로컬 환경 설정](docs/local-env.md) · [PostgreSQL 구성](db/postgresql/README.md)

## 사용자 매뉴얼

1. **찾기** — 홈 또는 AI 검색에서 검색어를 입력합니다. 결과가 비면 기간·분류를 초기화하거나 다른 검색어로 시도합니다.
2. **확인하기** — 근거 카드에서 ID·확인일·출처를 대조하고 원문을 엽니다. 근거를 다시 찾으려면 Proof Lab에서 같은 ID를 검색합니다.
3. **둘러보기** — 데이터 갤럭시에서 주제를 선택하거나 탐사 레이더에서 연결된 자료를 확인합니다. 자료 날짜와 수집 시각을 구분해 읽습니다.
4. **감상하기** — 앨범·음악에서 BE와 Dynamite를 찾아 ERA WINDOW를 엽니다. 영상 재생이 안 되면 공식 영상 연결 상태를 확인하고 다른 곡으로 비교합니다.
5. **기록 관리** — 설정에서 현재 브라우저의 검색 기록을 확인하거나 삭제할 수 있습니다.

오류를 공유할 때 화면 이름, 자료 ID나 곡명, 재현 순서와 캡처를 남깁니다. 비밀번호·API 키·DB 접속 문자열은 공유 자료에서 제외합니다.

## 로컬 검수 결과

**2026-12-10 발표기획서 기록 기준** · Windows · Python 3.12.10 · Node.js 24.21.0 · 커밋 `7c9ac21`

| 검사 | 기록 |
| --- | --- |
| 화면·자료 처리 자동 검사 | 35개 통과 |
| Python 서버 격리 검사 | 17개 통과 |
| API 계약 검사 | 31개 조건 통과 |
| 프런트엔드 빌드 | 성공 |

일부 HTTP 검사는 당시 `httpx2` 누락으로 보류했습니다. 실제 휴대폰 터치, 전체 영상 재생, 운영 DB 쓰기는 이 검수 범위에서 제외됐습니다. 12월 14일 이전 기록에서는 Cloud SQL 연결·스키마 확인, 검색과 팀 인증 후 AI 요약을 추가로 확인했습니다.

## Windows에서 실행하기

VS Code에서 저장소 루트를 열고 PowerShell에서 실행합니다. 기준 환경은 **Node.js 22.12 이상, Python 3.12**입니다.

```powershell
npm.cmd ci
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm.cmd run build
.\.venv\Scripts\python.exe -m uvicorn server.main:app --host 127.0.0.1 --port 8000
```

브라우저에서 [로컬 서비스](http://127.0.0.1:8000/) 또는 [API 문서](http://127.0.0.1:8000/docs)를 엽니다. 공동 DB와 선택형 AI 요약을 사용하려면 서버 환경을 설정합니다. [로컬 환경 설정](docs/local-env.md)

## 참고 문서

[발표기획서](docs/%EB%B0%9C%ED%91%9C%EA%B8%B0%ED%9A%8D%EC%84%9C.pdf) · [DB 설계와 API 계약](docs/heum-delivery-contract.md) · [OpenAPI 명세](docs/daily/2026-12-09/api-openapi.json) · [기존 화면 캡처](docs/screenshots)
