# BTS TRIO · BTS Data Galaxy

BTS의 활동, 차트·수상 기록, 앨범·음악, 보도 자료를 탐색하는 웹서비스입니다. 통합 검색으로 자료를 찾고, Proof Lab에서 답변의 근거와 출처를 확인할 수 있습니다.

[팀 미리보기](https://bts-trio-preview.onrender.com/) · [화면설계서](#화면설계서) · [기능·요구사항정의서](#기능요구사항정의서) · [Windows에서 실행하기](#windows에서-실행하기)

<!-- home-screen -->
<a id="home-screen"></a>

[![S01 홈 실제 배포 화면](docs/screenshots/01-home.jpg)](https://bts-trio-preview.onrender.com/#home)

## 주요 기능

| 기능 | 할 수 있는 일 |
| --- | --- |
| 통합 검색과 Proof Lab | 뉴스·영상·음악·차트·참고자료를 검색하고, AI 요약의 인용 ID에서 저장 근거와 원문을 엽니다. |
| AI 탐사 레이더 | 곡·영상·활동의 연결과 차트 변동 후보를 탐색하고, 비교에 사용된 주차별 기록을 확인합니다. |
| 데이터 갤럭시 | 주요 성과, 글로벌 영향력, 활동 타임라인, 앨범·음악, 멤버 정보, 활동 콘텐츠를 탐색합니다. |
| ERA WINDOW | 앨범·수록곡과 연결된 공식 영상을 확인합니다. 음악 자료실의 감상 목록에서 리믹스·MR·반주 버전을 제외합니다. 같은 BTS TRIO 탭에서 이동하면 미니 플레이어에서 재생을 이어갈 수 있습니다. |
| 아카이브와 보도·분석 리포트 | 활동·공연·팝업·콘텐츠를 탐색하고 수집 기사와 검토를 거친 게시물을 확인합니다. |

## 빠른 데모

1. [AI 검색](https://bts-trio-preview.onrender.com/#search?q=Butter)에서 **Butter**를 검색합니다. **AI로 요약하기**를 선택하고 답변의 인용 ID를 확인합니다.
2. [Proof Lab의 G-02](https://bts-trio-preview.onrender.com/#proof?q=G-02)에서 그래미 후보 기록과 출처를 엽니다.
3. [앨범·음악](https://bts-trio-preview.onrender.com/#music)에서 `Dynamite`를 검색하고 **BE → ERA WINDOW · 앨범 열기**를 선택합니다. 재생 후 창을 닫고 같은 탭에서 다른 메뉴로 이동합니다. 미니 플레이어의 **창 열기**로 돌아오면 곡과 재생 위치, 음량이 유지됩니다.

## 데이터와 운영

GitHub Actions는 뉴스·영상·음악 수집을 한국 시간 오전 9시와 오후 6시에 예약합니다. 자동 저장이 활성화된 성공 실행은 결과를 GCP Cloud SQL PostgreSQL에 저장한 뒤 재조회합니다. 통합 검색과 근거 상세는 공동 DB 자료와 등록 파일을 함께 사용합니다. 검색은 키워드와 별칭을 사용하며, AI 요약은 검색된 근거를 입력으로 사용합니다. 화면에서 수집 자료, AI 요약, 사람 검토·승인 상태를 구분합니다.

React/Vite로 화면을 빌드하고 FastAPI에서 화면과 API를 함께 제공합니다. Render 팀 미리보기는 GitHub `main`을 자동 배포합니다. 2026년 12월 9일 KST 문서 검수 기준 운영 커밋은 `3acc1d6`입니다. [Render 배포 기록](https://dashboard.render.com/web/srv-dbui9s5g1s2s73bupcjg/deploys/dep-dccbkbuk1f9s73a7mf20)

## 화면설계서

기준 화면은 2026-12-09 KST Render 팀 미리보기입니다. 배포 커밋은 `3acc1d6`입니다. 아래 링크로 실제 화면을 열 수 있습니다. 화면 ID는 [기능·요구사항정의서](#기능요구사항정의서)와 공통으로 사용합니다. [팀 미리보기](https://bts-trio-preview.onrender.com/) · [배포 기록](https://dashboard.render.com/web/srv-dbui9s5g1s2s73bupcjg/deploys/dep-dccbkbuk1f9s73a7mf20)

### 메뉴 구조

| 상단 위치 | 화면 |
| --- | --- |
| BTS RAG Data Galaxy 로고 | S01 홈 |
| AI 검색 | S02 AI 검색 |
| AI 탐사 레이더 | S04 탐사 레이더 |
| 데이터 갤럭시 | S05 주요 성과, S06 글로벌 영향력, S07 활동 타임라인, S08 앨범·음악, S09 멤버 정보, S10 아카이브(활동 콘텐츠) |
| 아카이브 | S10 아카이브 |
| 보도·분석 리포트 | S11 보도·분석 리포트 |
| 프로젝트 메뉴 | S12 프로젝트 소개, S03 근거 검증, S13 데이터 & 출처, S14 설정 |

### 화면별 구성과 이동

| ID / 실제 화면 | 화면 구성 | 사용자 조작과 연결 화면 |
| --- | --- | --- |
| S01 [홈](https://bts-trio-preview.onrender.com/#home) | 중앙 질문 입력·추천 질문·데이터 노드, 데이터 현황과 미니 레이더, Proof Lab·업데이트 피드, 타임캡슐과 앨범 여정 | 질문 제출 → S02와 같은 검색 자료 표시. 데이터 노드 선택 → 주제 미리보기. 본문 링크로 주제 상세 또는 S03 이동. |
| S02 [AI 검색](https://bts-trio-preview.onrender.com/#search?q=Butter) | 질문 입력, 검색 결과 수, 자료 카드와 출처, AI 요약 및 답변 저장 조작부 | 검색어 입력 → 자료 목록. AI 요약 실행 → 인용 ID가 포함된 답변. ID 또는 근거 상세 → S03. 일치 자료가 없으면 0건 안내. |
| S03 [근거 검증](https://bts-trio-preview.onrender.com/#proof?q=G-02) | 근거 목록과 검색·분류, 선택한 자료의 ID·내용·출처 링크·검토 안내 | 목록이나 다른 화면의 근거 ID 선택 → 같은 ID 상세. **출처 원문 열기** → 등록된 외부 출처. |
| S04 [AI 탐사 레이더](https://bts-trio-preview.onrender.com/#radar) | 검색·분류, 자료 관계망, 선택 자료 상세, 순위 변동 후보 | 노드·연결 선택 → 관계 설명과 자료. 차트 후보 선택 → 비교 주차·순위·출처. 근거 링크 → S03. |
| S05 [주요 성과](https://bts-trio-preview.onrender.com/#achievements) | 차트 기간·범위 선택, 주간 그래프·표, 수상 및 후보 목록 | 곡·차트·국가·기간을 선택하고 주간 기록을 비교. 표의 근거 → S03. 차트와 수상 목록의 날짜 기준을 화면에서 확인. |
| S06 [글로벌 영향력](https://bts-trio-preview.onrender.com/#impact) | 분야·연도·출처 필터, 자료 요약과 출처 | 조건 선택 → 관련 영향력 자료 표시. 자료별 원문 확인. |
| S07 [활동 타임라인](https://bts-trio-preview.onrender.com/#timeline) | 시대·활동 유형·기간·정렬, 시간축과 활동 카드 | 조건 선택 → 시간축 및 상세 활동 탐색. 활동의 근거 또는 출처로 이동. |
| S08 [앨범·음악](https://bts-trio-preview.onrender.com/#music) | 음악 분류, 제목·멤버·연도 필터, 앨범 카드, 수록곡 펼치기 | 앨범 선택 또는 곡 버튼으로 ERA WINDOW 열기. 미연결 곡은 화면에 연결 대기 상태 표시. |
| S09 [멤버 정보](https://bts-trio-preview.onrender.com/#members) | 멤버별 프로필과 관련 기록 | 멤버 선택 → 해당 프로필과 자료. |
| S10 [아카이브](https://bts-trio-preview.onrender.com/#archive) | 전체·공연·팝업·콘텐츠·음악 분류, 항목 카드와 출처 | 분류 선택 → 해당 자료 목록. 데이터 갤럭시의 활동콘텐츠와 상단 아카이브가 같은 화면을 엽니다. |
| S11 [보도·분석 리포트](https://bts-trio-preview.onrender.com/#reports) | 수집 보도와 승인 기사·분석 내용 탐색 | 항목 선택 → 기사 내용과 출처 또는 연결 근거 확인. |
| S12 [프로젝트 소개](https://bts-trio-preview.onrender.com/#about) | 프로젝트 목적과 안내 | 프로젝트 메뉴에서 진입. |
| S13 [데이터 & 출처](https://bts-trio-preview.onrender.com/#sources) | 자료의 출처와 데이터 안내 | 프로젝트 메뉴 또는 홈의 출처별 현황에서 진입. |
| S14 [설정](https://bts-trio-preview.onrender.com/#settings) | 브라우저 검색 기록 관리, 근거 검증 안내 | 기록 확인 또는 삭제. Proof Lab 링크로 S03 이동. |

### 실제 배포 자료화면

2026년 12월 9일에 Render에서 직접 캡처했습니다. 제목 또는 이미지를 누르면 해당 서비스 화면으로 이동합니다.

#### [S01 홈](https://bts-trio-preview.onrender.com/#home)

[README 상단 홈 자료화면](#home-screen)

중앙 검색창과 데이터 노드, 좌우의 데이터 현황·Proof Lab·업데이트 피드를 볼 수 있습니다.

#### [S02 AI 검색](https://bts-trio-preview.onrender.com/#search?q=Butter)

[![S02 AI 검색 실제 배포 화면](docs/screenshots/02-search.jpg)](https://bts-trio-preview.onrender.com/#search?q=Butter)

Butter 검색 결과와 오른쪽 근거 패널을 함께 표시합니다.

#### [S03 근거 검증](https://bts-trio-preview.onrender.com/#proof?q=G-02)

[![S03 근거 검증 실제 배포 화면](docs/screenshots/03-proof.jpg)](https://bts-trio-preview.onrender.com/#proof?q=G-02)

왼쪽에서 근거를 찾고, 오른쪽에서 G-02의 내용과 출처 원문 열기 버튼을 확인합니다.

#### [S04 AI 탐사 레이더](https://bts-trio-preview.onrender.com/#radar)

[![S04 AI 탐사 레이더 실제 배포 화면](docs/screenshots/04-radar.jpg)](https://bts-trio-preview.onrender.com/#radar)

검색·분류, 자료 관계망, 선택한 자료의 상세 패널을 한 화면에 배치했습니다.

#### [S05 주요 성과](https://bts-trio-preview.onrender.com/#achievements)

[![S05 주요 성과 실제 배포 화면](docs/screenshots/05-achievements.jpg)](https://bts-trio-preview.onrender.com/#achievements)

상단에서 기록 현황을 보고, 차트 조건과 수상·후보 기록을 나누어 탐색합니다.

#### [S06 글로벌 영향력](https://bts-trio-preview.onrender.com/#impact)

[![S06 글로벌 영향력 실제 배포 화면](docs/screenshots/06-impact.jpg)](https://bts-trio-preview.onrender.com/#impact)

분야·연도·출처로 좁히고 관련 근거를 확인합니다.

#### [S07 활동 타임라인](https://bts-trio-preview.onrender.com/#timeline)

[![S07 활동 타임라인 실제 배포 화면](docs/screenshots/07-timeline.jpg)](https://bts-trio-preview.onrender.com/#timeline)

시대와 활동 유형·날짜를 선택하고 시간축과 활동 카드를 확인합니다.

#### [S08 앨범·음악](https://bts-trio-preview.onrender.com/#music)

[![S08 앨범·음악 실제 배포 화면](docs/screenshots/08-music.jpg)](https://bts-trio-preview.onrender.com/#music)

앨범과 수록곡을 제목·멤버·연도로 찾아 ERA WINDOW를 엽니다.

#### [S09 멤버 정보](https://bts-trio-preview.onrender.com/#members)

[![S09 멤버 정보 실제 배포 화면](docs/screenshots/09-members.jpg)](https://bts-trio-preview.onrender.com/#members)

멤버별 소개, 디스코그래피와 관련 자료를 확인합니다.

#### [S10 아카이브](https://bts-trio-preview.onrender.com/#archive)

[![S10 아카이브 실제 배포 화면](docs/screenshots/10-archive.jpg)](https://bts-trio-preview.onrender.com/#archive)

공연·투어, 팝업·전시, 영상·콘텐츠와 음악을 분류별로 탐색합니다.

#### [S11 보도·분석 리포트](https://bts-trio-preview.onrender.com/#reports)

[![S11 보도·분석 리포트 실제 배포 화면](docs/screenshots/11-reports.jpg)](https://bts-trio-preview.onrender.com/#reports)

수집 보도, 등록 보도자료, 분석리포트와 승인 기사 탭을 확인합니다.

#### [S12 프로젝트 소개](https://bts-trio-preview.onrender.com/#about)

[![S12 프로젝트 소개 실제 배포 화면](docs/screenshots/12-about.jpg)](https://bts-trio-preview.onrender.com/#about)

서비스의 이용 범위와 Proof Lab 안내를 확인합니다.

#### [S13 데이터 & 출처](https://bts-trio-preview.onrender.com/#sources)

[![S13 데이터 & 출처 실제 배포 화면](docs/screenshots/13-sources.jpg)](https://bts-trio-preview.onrender.com/#sources)

출처별 등록 자료와 연결 현황을 확인합니다.

#### [S14 설정](https://bts-trio-preview.onrender.com/#settings)

[![S14 설정 실제 배포 화면](docs/screenshots/14-settings.jpg)](https://bts-trio-preview.onrender.com/#settings)

이 브라우저의 검색 기록을 확인하거나 지우고 Proof Lab으로 이동합니다.

### ERA WINDOW와 미니 플레이어

실제 화면을 재현하려면 S08에서 `Dynamite`를 검색하고 **BE → ERA WINDOW · 앨범 열기**를 선택합니다. BE의 수록곡은 8곡입니다.

| 화면 상태 | 배치와 조작 |
| --- | --- |
| 전체 창 | 상단에 닫기와 앨범 풍경을 표시합니다. 풍경 아래에서 앨범·곡 선택, 이전·다음 곡, 재생·일시정지와 음량을 조작합니다. 하단에는 앨범 정보, 곡 해설·가사 상태, 공식 플레이어와 출처가 있습니다. |
| 재생 후 닫기 | 사이트 화면 오른쪽 아래에 공식 영상, 곡명·재생 위치, 재생·일시정지, 음량, 창 열기와 재생 종료를 표시합니다. |
| 다시 열기 | 같은 영상 재생 위치와 음량을 유지한 채 전체 창을 엽니다. 같은 사이트 탭의 내부 메뉴 이동을 지원합니다. |

[![BE 앨범의 ERA WINDOW 실제 배포 화면](docs/screenshots/08a-era-window.jpg)](https://bts-trio-preview.onrender.com/#music)

[![사이트 화면 하단 미니 플레이어 실제 배포 화면](docs/screenshots/08b-mini-player.jpg)](https://bts-trio-preview.onrender.com/#music)

### 모바일과 키보드

- 320px와 390px의 최종 Render 검수에서 AI 검색 버튼, 데이터 갤럭시·프로젝트 하위 메뉴가 화면 안에 표시됐습니다. 실제 휴대폰의 터치·재생 환경은 브라우저 화면 폭 검수와 별도입니다.
- 하위 메뉴는 항목 선택, 바깥 클릭, Esc로 닫습니다. ERA WINDOW에서 Esc 또는 닫기 버튼을 사용해 사이트 탐색으로 돌아갑니다.

<a href="https://bts-trio-preview.onrender.com/#archive"><img src="docs/screenshots/15-mobile-navigation.jpg" alt="390px에서 데이터 갤럭시 하위 메뉴를 연 실제 화면" width="390"></a>

## 기능·요구사항정의서

2026-12-09 KST 배포를 기준으로, 사용자가 화면에서 할 수 있는 일과 통과 기준을 정리합니다. S01~S14는 [화면설계서](#화면설계서)의 실제 화면 ID입니다.

### 사용자 요구와 기능

| ID | 화면 | 사용자 요구 | 기능과 통과 기준 |
| --- | --- | --- | --- |
| FR-01 | S01, S02 | 여러 자료에서 질문에 맞는 기록을 한 번에 찾고 싶다. | 키워드·별칭·근거 ID로 검색한다. `Butter` 검색에 관련 자료가 표시되고, 등록된 신규 뉴스 ID를 검색하면 해당 기사가 반환된다. 빈 질문에는 입력을 안내하고, 일치 자료가 없으면 0건을 표시한다. |
| FR-02 | S02, S03 | AI 답변의 근거와 원문을 확인하고 싶다. | AI 요약이 검색된 자료의 ID를 인용한다. 인용 또는 근거 카드를 누르면 동일 ID의 상세가 열리고, 출처 링크가 표시된다. 답변과 사람 검토 상태를 구분한다. |
| FR-03 | S04, S03 | 차트 변화가 어떤 자료에 연결되는지 알고 싶다. | 레이더에서 노드·관계를 선택하면 관련 자료와 근거를 표시한다. 후보 상세에서 비교 주차, 순위, 출처를 확인하고 근거 상세로 이동할 수 있다. |
| FR-04 | S05, S06, S07 | 성과·영향력·활동을 기간이나 분야로 좁히고 싶다. | 주요 성과는 곡·차트·국가·기간을 선택해 주간 기록을 볼 수 있다. 영향력과 타임라인은 화면의 필터를 사용해 해당 목록을 읽고 출처를 열 수 있다. 기간 경계와 복합 필터는 별도 검수 항목으로 남긴다. |
| FR-05 | S08 | 발매판과 수록곡을 확인하고 연결된 공식 영상을 열고 싶다. | 같은 발매판 안의 중복 트랙을 정리하고, 리믹스·MR·반주 표기 버전을 감상 목록에서 제외한다. BE 화면은 1~8번을 각 한 번 표시한다. 영상이 연결된 곡에서 ERA WINDOW로 이동할 수 있다. |
| FR-06 | S08, 공통 | 다른 메뉴를 보면서 재생을 이어가고 싶다. | 재생을 시작한 뒤 전체 창을 닫으면 하단 미니 플레이어가 표시된다. 같은 탭의 내부 메뉴를 이동해도 곡과 재생 위치가 이어지며, 다시 열 때 음량이 유지된다. 일시정지·재개·종료를 제공한다. |
| FR-07 | S09, S10, S11 | 멤버 자료, 활동, 기사와 리포트를 찾고 싶다. | 멤버와 활동 분류로 자료를 찾고, 아카이브에서 활동 카드와 출처를 연다. 기사 및 리포트 화면에서 수집 보도와 게시 승인된 자료를 구분한다. |
| FR-08 | S02, S03, S10 | 수집된 새 자료를 서비스에서 검색하고 싶다. | 예약 수집 성공 자료를 GCP DB에 저장·재조회한다. 검수용 뉴스 ID `NEWS-267e539cb1234d60882d`가 아카이브, 통합 검색, 근거 상세에서 같은 기사로 표시된다. |
| FR-09 | 공통, S12~S14 | 모바일에서도 메뉴와 프로젝트 정보를 열고 싶다. | 320px와 390px에서 AI 검색, 데이터 갤럭시, 프로젝트 메뉴가 화면 안에 위치하고 상세 화면으로 이동한다. 메뉴 선택·바깥 클릭·Esc로 하위 메뉴를 닫을 수 있다. |
| FR-10 | S14 | 이 브라우저의 검색 기록을 관리하고 싶다. | 설정에서 등록된 검색 기록 수와 삭제 조작을 제공한다. 기록이 없으면 빈 상태를 보여준다. |

### 데이터·운영 요구

| ID | 요구사항 | 확인 기준 |
| --- | --- | --- |
| NFR-01 | 근거 추적 | 통합 검색과 Proof Lab에서 공통 자료 ID로 상세를 조회한다. DB 자료의 출처 표기와 원문 URL을 확인할 수 있다. |
| NFR-02 | 장애·빈 상태 안내 | 수집 자료 DB가 없거나 조회에 실패하면 사용 가능한 파일 자료를 사용한다. 화면은 로딩, 빈 결과와 연결 상태를 구분해 안내한다. |
| NFR-03 | 비밀 설정 보호 | 운영 DB·AI 서비스 키 등은 서버 환경 변수로 설정한다. 미리보기 인증과 AI 접근 조건을 서버에서 확인한다. |
| NFR-04 | 배포 추적 | GitHub `main`과 Render live 커밋을 대조할 수 있고, 배포 후 대표 검색·근거 상세·메뉴 이동을 재현할 수 있다. |

### 대표 검수 기록

| 범위 | 검수 결과와 근거 |
| --- | --- |
| 검색·RAG | `Butter` 요약에서 G-02·BTS-CHT-038 인용을 확인했습니다. 12월 9일 문서 작성 중 G-02의 상세와 Recording Academy 링크를 재확인했습니다. [실제 G-02 화면](https://bts-trio-preview.onrender.com/#proof?q=G-02) |
| 수집·DB·화면 반영 | 예약 실행에서 저장과 재조회 성공을 확인했고, 신규 뉴스로 아카이브·검색·근거 상세를 대조했습니다. [예약 실행](https://github.com/BTS-Trio/bts-trio/actions/runs/48040373038) · [GCP 검색 연동 PR](https://github.com/BTS-Trio/bts-trio/pull/78) |
| 음악·미니 플레이어 | BE 8곡 표시와 Dynamite 재생, 같은 탭 메뉴 이동, 재열기와 음량 유지를 확인했습니다. 새로 연결한 영상 13개의 개별 재생 상태는 별도 확인 항목입니다. [미니 플레이어 PR](https://github.com/BTS-Trio/bts-trio/pull/80) · [음악 정리 PR](https://github.com/BTS-Trio/bts-trio/pull/81) |
| 메뉴·모바일 | 데스크톱에서 주요 메뉴 경로를 확인했고, 수정 배포 후 320px·390px 브라우저에서 상단 및 하위 메뉴의 잘림과 이동을 재검수했습니다. [모바일 수정 PR](https://github.com/BTS-Trio/bts-trio/pull/83) |

API 요청·응답과 DB 관계는 [DB 설계와 API 계약](docs/heum-delivery-contract.md), [OpenAPI 명세](docs/daily/2026-12-09/api-openapi.json)에서 확인할 수 있습니다.

## Windows에서 실행하기

저장소 루트를 VS Code에서 열고 PowerShell 터미널에서 실행합니다. Node.js 22.12 이상과 Python 3.12를 기준으로 합니다.

```powershell
npm.cmd ci
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm.cmd run build
.\.venv\Scripts\python.exe -m uvicorn server.main:app --host 127.0.0.1 --port 8000
```

[로컬 서비스](http://127.0.0.1:8000/)와 [API 문서](http://127.0.0.1:8000/docs)를 열어 확인합니다. 개발 중에는 FastAPI를 실행한 상태에서 별도 터미널의 `npm.cmd run dev`로 화면을 수정할 수 있습니다. GCP, Supabase 등록 근거, 선택형 AI 요약 설정은 [로컬 환경 설정](docs/local-env.md)을 참고하세요.

## 산출물과 기술 문서

| 문서 | 내용 |
| --- | --- |
| [DB 설계와 API 계약](docs/heum-delivery-contract.md) | ERD, 테이블 역할, 주요 API와 자동 수집 |
| [OpenAPI 명세](docs/daily/2026-12-09/api-openapi.json) | 경로별 요청·응답 스키마 |
| [PostgreSQL 구성](db/postgresql/README.md) · [ERA WINDOW 자산](public/era-window/README.md) · [흠 에이전트 실험](experiments/heum_agent/README.md) | 개발·운영 참고 |
