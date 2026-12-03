# 작업 증빙자료 목록 · 2026년 12월 3일

원본 구글 문서: https://docs.google.com/document/d/1kzC7C5sPguF3bdDMqFBm_KDUvd3qj8xLjI24LkchHIc

이 파일은 원본 문서를 쉬운 한글로 정리한 GitHub 보관본입니다. Drive에는 구글 문서만 하나씩 두고, Word 파일은 내려받기용으로만 제공합니다.

작업 증빙자료 목록
2026년 12월 3일 | 박찬흠(흠) | BTS 트리오 프로젝트2
“증빙자료”는 내가 무엇을 했는지 보여 주는 자료입니다. 예를 들어 검사 결과 파일은 “잘 작동하는지 검사했다”는 사실을 보여 줍니다.

강사님께 무엇을 보여 드리면 되나요?
회의록: 왜 만들고, 누가 무엇을 맡고, 다음에 무엇을 할지 보여 줍니다.
개발로그: 실제로 만든 기능, 오류를 고친 과정, 검사 결과를 보여 줍니다.
이 목록: 그 설명을 뒷받침하는 원본 자료가 어디 있는지 알려 줍니다.
Drive에는 같은 내용의 구글 문서와 Word 사본을 나란히 두지 않습니다. 구글 문서를 원본 한 개로 보관하고 Word는 필요할 때 내려받습니다.

작업한 코드와 합친 기록
기능을 추가한 기록: https://github.com/BTS-Trio/bts-trio/commit/dbece39aae7e0317c7502e1ed142024993aaf868
기능 검토 요청 PR #1: https://github.com/BTS-Trio/bts-trio/pull/1
기록 보관 요청 PR #3: https://github.com/BTS-Trio/bts-trio/pull/3
두 요청을 공동 최종본에 합쳤습니다. 이것만으로 모든 기능 연결이나 공개 서비스 확인을 끝냈다는 뜻은 아닙니다.

검사 자료는 무엇을 뜻하나요?
아래 주소에 검사·실행 파일 8개가 있습니다.
https://github.com/BTS-Trio/bts-trio/tree/dbece39aae7e0317c7502e1ed142024993aaf868/docs/evidence/20261203-research
01_test_results.txt: 새 탐사 기능 11건과 기존 웹 기능 7건의 검사 결과입니다.
02_test_results.txt: 기존 인공지능 질문 기능 9건의 검사 결과입니다.
03_python_compatibility.txt: Python 3.10 문법 검사 결과입니다. 해당 버전에서 직접 실행했다는 뜻은 아닙니다.
04_javascript_syntax.txt: 화면을 움직이는 코드의 문법 검사 결과입니다.
05_pipeline_run.json: 저장한 팀 자료를 다시 처리한 기록입니다. 최신 외부 기사를 수집한 증거는 아닙니다.
06_local_status.json: 자료 수와 검토 상태를 적은 파일입니다. 당시 총 자료 324건, 추가 확인 대상 5건, 초안 1건, 사람 검토 0건이었습니다.
07_unreviewed_draft.json: 근거 번호를 붙인 초안입니다. 사람이 확인하기 전 자료입니다.
check_summary.json: 어떤 검사 명령을 실행했고 성공했는지 정리한 파일입니다.
최종본과 합친 뒤 다시 검사한 결과는 아래 주소의 merge_check_1.txt와 merge_check_2.txt에 있습니다.
https://github.com/BTS-Trio/bts-trio/tree/efa6d1dc676b3a54788e75ad9f8d9e75f0f57b3c/docs/daily/2026-12-03

실제로 사용한 자료
태님의 조사표: https://docs.google.com/spreadsheets/d/1JDbWhe_ypfG1EAaK30NoKZ4GcTlHAMIXyHZ9MoI47Lo/edit
가져온 자료 사본: https://github.com/BTS-Trio/bts-trio/blob/dbece39aae7e0317c7502e1ed142024993aaf868/data/team/tae_standard_20261203.json
직접 읽은 첨부 업무표: BTS_TRIO_프로젝트2_업무분담(2).xlsx
흠 시트 A6:I17의 12개 업무와 공동협업 시트 A6:I14의 9개 업무를 확인했습니다. 표의 진행 상태는 모두 “미확인”이며 임의로 바꾸지 않았습니다.
다른 자료와 구분하기 위한 원본 파일 확인 번호(SHA-256):
b1c79b9a8bade745741e42c34d77d94bab2d38116ce67f428cfcfc149279e0b7
파일 크기는 14,212바이트입니다. 이 번호는 자료 내용이 같은지 비교할 때 쓰며, 정보가 사실이라는 인증 번호는 아닙니다.

코드 파일은 어떤 일을 하나요?
server/research_core.py: 자료 저장, 변경 이력, 비교, 초안, 사람 검토를 처리합니다.
server/evidence_search.py: 질문에 맞는 자료를 찾습니다.
server/research_api.py: 찾은 결과를 화면에 전달합니다.
server/pipeline.py: 저장된 자료를 다시 처리하고 실패 기록을 남깁니다.
server/bert_adapter.py: 글을 분류하는 인공지능을 나중에 연결할 준비입니다.
public/heum-research.html: 흠님 컴퓨터에서 보는 개발 화면입니다.
server/test_research.py: 기능이 예상대로 작동하는지 검사합니다.
docs/supabase_research_draft.sql: 온라인 자료 보관함의 설계안입니다. 실제 적용하지 않았습니다.

캡처와 영상은 있나요?
오늘 새 탐사 작업실의 동작은 확인했지만 새 화면 캡처나 녹화 파일을 만들지는 않았습니다.
사용자가 올린 개발 순서와 API 안내 이미지 2장은 계획 자료입니다. 기능이 실제 작동한다는 증거로 바꾸어 설명하지 않습니다.
12월 2일에 만든 제출 자료와 영상은 그날의 자료입니다. 오늘 새 기능의 증거라고 하지 않습니다.
앞으로 기사 목록, 출처·날짜·갱신 시각, 수집 실패 안내, 중복 방지 결과를 캡처할 계획입니다.

기존 압축 자료는 어디 있나요?
흠님 컴퓨터에 BTS_TRIO_Heum_20261203_Source_and_Evidence.zip 파일을 만들고 정상적으로 열리는지 검사했습니다.
위치는 C:/Users/PC/Documents/ChatGPT/BTS_TRIO/submission-materials/20261203_Heum 입니다.
이 압축 파일은 당시 코드와 검사 기록 묶음입니다. 이후 바꾼 쉬운 말 문서까지 모두 들어 있다고 표현하지 않습니다. Drive에 이 압축 파일 자체를 올린 것도 아닙니다.

제출하기 전에 확인할 것
수치·날짜·곡명·수상 여부는 공식 원문과 다시 비교합니다.
자료 번호가 붙었다고 사실 확인이 끝난 것은 아닙니다.
이용 키나 비밀번호, 개인정보가 문서와 캡처에 없는지 확인합니다.
기사 전체나 영상을 복사하지 않고 허용된 범위의 정보와 출처 주소를 사용합니다.
만든 것, 검사한 것, 아직 만들지 않은 것을 나누어 설명합니다.

보관 위치와 중복 방지
공식 보관 폴더: https://drive.google.com/drive/folders/1gQDiTpb3p3anpPqzfkeILpn3YI0-_zNV
회의록·개발로그·증빙 목록은 각각 구글 문서 한 개로 보관합니다. 같은 날짜 문서는 덮어 고치며, Word 파일은 다운로드용으로만 만듭니다.
매일 오후 6시에 정리하도록 설정했습니다. 컴퓨터나 계정에 접근하지 못하면 그 부분은 확인하지 못했다고 알립니다.


추가 증빙: 실제 뉴스 연결
수집 코드: fetch_bts_news.py, server/news.py
실제 기사 저장 파일: public/data/bts_news.json — Google 뉴스 20건, 기사 내용의 사실 확인은 대기.
팀 곡 목록: public/data/bts_song_catalog.json — 190개, 전곡 누락 여부 확인 대기.
화면 코드: src/news.jsx, src/news.css, src/main.jsx
예약 설정: .github/workflows/update_news.yml — 한국 시간 오전 9시·오후 6시, 실제 예약 실행은 확인 전.
검사 코드: server/test_news.py. 총 36개 검사 통과, 웹사이트 빌드 성공.
직접 확인: http://127.0.0.1:8004/#press (이 컴퓨터 전용 주소).
쉬운 사용 안내와 남은 일: docs/heum-news-20261203.md


추가 증빙: 기사 미리보기
화면 구현: src/NewsCard.jsx, src/news.jsx, src/news.css
제공된 설명·사진 읽기: server/news.py
사진 주소 안전성·설명 정리 검사: server/test_news.py — 뉴스 관련 11개 통과.
브라우저 확인: 20개 기사에 버튼 표시, 버튼으로 열기, Esc로 닫기, Tab으로 다음 기사 확인.
실제 자료 제한: 20건 모두 사진·별도 설명 없음. 누락 안내와 제목·출처·날짜·원문 링크를 확인했습니다.
팀 공유: https://bts-trio-preview.onrender.com/#press — 외부 인증 필요(401 확인), 새 버전 배포 완료는 미확인.


추가 증빙: 접속 오류와 떠 있는 카드
수정 파일: src/NewsCard.jsx, src/news.css, start-news-preview.cmd.
오류 증거: 사용자 화면 ERR_CONNECTION_REFUSED, 8004 수신 서버 없음 확인.
카드 검수: 문서 본문의 별도 카드, 고정 위치, 너비 400px, 기사 버튼 20개, 영역 밖 포인터 이동 후 카드 닫힘 확인.
검사: 뉴스 관련 11개 통과, 웹사이트 빌드 성공.
제한: 임시 서버는 작업 환경 종료 후 중지될 수 있습니다. PC에서 start-news-preview.cmd를 직접 실행하고 창을 유지해야 계속 접속됩니다. 실제 사진·설명 제공 여부는 기존과 같습니다.


추가 증빙: Google 뉴스 RSS 전용 전환
수집·화면·자동화: server/news.py, src/news.jsx, src/NewsCard.jsx, src/home-lower.jsx, .github/workflows/update_news.yml.
실제 자료: public/data/bts_news.json — 한국어 20건·영문 20건 새 수집, 이전 자료 포함 43건 보관.
검사: server/test_news.py 13개. 추가 검사 로그는 docs/daily/2026-12-03/rss_only_check.txt.
사용법과 범위: docs/heum-news-20261203.md. 네이버 API 신청과 카드 등록은 중단했습니다.
공식 유튜브 영상 수집과 로컬 접속 오류 처리
코드: server/videos.py, server/test_videos.py, src/videos.jsx, src/videos.css, fetch_bts_videos.py, start-preview.ps1, start-news-preview.cmd.
자료: public/data/bts_videos.json. 검사 기록: docs/daily/2026-12-03/video_check.txt. 사용 설명: docs/heum-videos-20261203.md.
원본 피드: https://www.youtube.com/feeds/videos.xml?channel_id=UCLkAepWjdylmXSltofFvsYQ 와 https://www.youtube.com/feeds/videos.xml?channel_id=UC3IZKseVpdzPSBaWxBxundA
영상 파일은 내려받지 않았다. 제목과 공식 영상 주소 등 메타정보만 저장했다. 영상 내용, 원문과 게시일의 독립 검증은 별도다.

앨범·음악 작업 증빙 추가
구현 코드: server/music.py, server/test_music.py, fetch_bts_music.py, src/music.jsx, src/music.css, server/main.py, src/main.jsx.
자료 파일: public/data/bts_music.json. 로컬 자료함: var/music.sqlite3이며 GitHub에는 올리지 않는다.
검사 기록: docs/daily/2026-12-03/music_check.txt. 사용 설명: docs/heum-music-20261203.md.
확인 결과: 발매 묶음 211개, 수록곡을 받은 묶음 9개, 수록곡 75항목. SQLite와 JSON의 개수가 일치한다. 화면용 파일과 API의 HTTP 200 응답을 확인했다. 이전 기사·영상 기능은 사용자가 VS Code 종료 후에도 정상 작동한다고 보고하고 화면 캡처를 제공했다.
자료 출처: https://musicbrainz.org/doc/MusicBrainz_API 와 https://musicbrainz.org/artist/0d79fe8e-ba27-4859-bb8c-2f255f346853
표지 출처: https://musicbrainz.org/doc/Cover_Art_Archive/API
음원과 가사는 수집하지 않는다. 앨범 표지 연결은 실패 시 기호로 대체한다. 발매일과 곡 구성은 공식 원문 확인이 필요하다.

통합 검색 작업 증빙 추가
코드: server/knowledge.py, server/knowledge_api.py, server/test_knowledge.py, build_bts_knowledge.py, src/knowledge-search.js, src/collected-search.jsx, scripts/test_knowledge_search.mjs.
자료: public/data/bts_knowledge.json. 로컬 숫자 검색 자료함: var/knowledge.sqlite3. DB와 개인 질문 실행 기록은 GitHub에 올리지 않는다.
검사 기록: docs/daily/2026-12-03/knowledge_check.json. 설명: docs/heum-knowledge-20261203.md. Python 검사 64개와 검색 코드 결과 비교 8개 질문을 확인했다.
재현: 프로젝트 폴더에서 python build_bts_knowledge.py, node scripts/test_knowledge_search.mjs를 실행한다. 기본 자료 찾기는 LLM 호출이 없다. 실제 LLM 요약 실행 증거는 이번 기록에 포함되지 않는다.
근거 번호는 시스템의 자료 구분 이름이다. MUSIC 번호는 음악 자료, VIDEO 번호는 영상 자료, NEWS 번호는 기사 제목 자료이며 공식 기관이 부여한 인증 번호가 아니다.

타임캡슐과 LLM 준비 상태 증빙 추가
변경 코드: src/collected-calendar.js, src/collected-calendar.css, src/today-archive.jsx, src/collected-search.jsx, server/knowledge_api.py, server/test_knowledge.py.
달력 검사: scripts/test_collected_calendar.mjs. 실제 저장 자료와 새 준비 상태 응답 기록: docs/daily/2026-12-03/capsule_check.json.
설명: docs/heum-capsule-20261203.md. 사용자 직접 키 입력용 준비 파일: start-preview-ai.ps1. 키 파일은 만들지 않으며 이 실행 파일을 통한 실제 키 입력과 LLM 호출은 미실행이다.
확인: 기존 서버 요약 요청 HTTP 405, 준비 상태 404와 빈 설정을 확인한 후 새 서버로 재시작했다. 새 준비 상태는 HTTP 200과 live_disabled, 무료 검색은 HTTP 200이다. Python 65개, 달력 10개, 검색 비교 8개, 빌드가 통과했다. GOLDEN과 Standing Next to You의 11월 3일 기록 및 12월 3일 기록 3개를 실제 저장 자료에서 확인했다.
사용자 제공 화면: GOLDEN 설명과 MusicBrainz GOLDEN 발매판 수록곡 페이지, LLM 연결 실패 화면. 새 UI 직접 조작 결과와 실제 모델 응답 증거는 아직 포함되지 않는다.

