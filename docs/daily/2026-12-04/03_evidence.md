# 작업 증빙자료 목록, 2026년 12월 4일

박찬흠(흠), BTS_TRIO 프로젝트2

## 실제 확인 자료

- `server/news_review.py`: 저장 기사 제목·매체·게시일·원문 주소를 검토 자료로 바꿉니다. 기사 전문은 가져오지 않습니다.
- `server/research_api.py`, `server/research_core.py`: 선택 기사 초안과 원문·초안 검토 상태를 연결합니다.
- `public/heum-research.html`, `public/research-review.js`: 기사 선택과 승인 전 확인 기능입니다.
- `server/test_news_review.py`: 중복 자료 방지, 승인 전 내보내기 차단, 자료 변경 후 재검토, 잘못된 날짜·주소와 외부 접근 차단 검사입니다.
- `server/knowledge_api.py`, `src/collected-search.jsx`, `server/test_knowledge.py`: AI 연결 오류 구분과 비밀정보를 반환하지 않는 검사입니다.
- `start-preview-ai.ps1`: 본인 터미널의 숨김 키 입력과 한국어 안내입니다. 실제 모델 성공 증거가 아닙니다.
- [review_check.json](review_check.json): 실제 저장 기사 43건 중 한 건으로 임시 초안을 만든 검사와 승인 전 내보내기 차단 결과입니다.

## 실행 명령과 결과

프로젝트 폴더에서 다음 명령을 실행했습니다.

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s server -p 'test_*.py' -v
.\.venv\Scripts\python.exe -m unittest discover -s experiments/heum_agent -p 'test_*.py' -v
node --check public/research-review.js
node scripts/test_collected_calendar.mjs
node scripts/test_knowledge_search.mjs
npm run build
```

서버 62개, 기존 AI 실험 9개, 날짜 조회 10개, 검색 비교 8개와 빌드가 통과했습니다. AI 실험을 처음에 모듈 이름으로 실행했을 때 검사 파일의 import 경로 문제로 실패했으며, 해당 폴더를 지정한 위 명령으로 다시 실행해 통과했습니다.

PowerShell 구문과 Python 3.10 문법 검사도 통과했습니다. 3.10.10에서 직접 실행한 것은 아닙니다.

## 미확인과 주의

실제 AI 응답은 키·모델 입력 후 확인해야 합니다. 새 화면의 직접 조작·캡처·영상·실제 기사 원문 검증·공개 배포는 이번 증거에 포함되지 않습니다. 자료 번호와 자동 검사 통과는 기사 내용의 사실 인증이 아닙니다. 운영 DB·키·개인 질문 기록은 Git에 넣지 않습니다.

Word 3종과 Google 결과 보고서는 오후 예약 정리에서 지정한 날짜별 규칙으로 저장·갱신할 대상입니다. 이 Markdown 작성만으로 Drive 제출까지 완료했다고 하지 않습니다.

## 추가 증빙: 키 입력 방식 선택

`scripts/test_ai_launcher.ps1`은 시작 파일을 별도의 임시 검사 폴더에 복사해 가상 클립보드·가상 키·가상 서버 실행으로 검사합니다. 실제 클립보드와 키를 읽거나 외부 API에 요청하지 않습니다. 선택한 경로에서만 클립보드를 읽는지, 가려진 키·빈 값을 거부하는지, 키를 출력하지 않고 기존 환경을 복구하는지를 포함한 5개 사례가 통과했습니다.

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\test_ai_launcher.ps1
```

실행 초기에는 검사 복사본을 둔 시스템 임시 경로의 서명 확인 때문에 검사하지 못했습니다. 실행 정책을 더 완화하지 않고 프로젝트의 별도 검사 폴더에서 다시 실행해 통과했습니다. 이것은 실제 API 키 붙여넣기 성공 증거가 아닙니다.
