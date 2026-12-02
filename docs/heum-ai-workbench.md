# BTS 프로젝트2 · AI 근거 조사 화면 연결

## 목적과 현재 범위

터미널에서 확인한 AI 기능을 웹의 질문 입력창과 연결한다. 질문을 보내면 답변·인용한 근거·관찰 가능한 실행 과정이 표시된다. 기존 팀 화면을 교체하지 않고 `/ai-workbench`에서 독립적으로 연결을 확인한다. 저장 자료만 검색하며, 차트 수집·변화 탐지·최종 사실 검증·기사 게시까지 완성한 것은 아니다.

## 실행하기

Windows PowerShell에서 `bts-trio-agent-work` 폴더를 사용한다. 실제 AI는 API 키를 설정했던 같은 터미널에서 서버를 시작해야 한다. 키는 화면 입력창에 넣지 않는다. 현재 설치된 프로젝트 전용 `.venv`를 사용한다.

```powershell
$env:BTS_TRIO_ENABLE_AI = "1"
.\.venv\Scripts\python.exe -m uvicorn server.main:app --host 127.0.0.1 --port 8002 --no-proxy-headers
```

브라우저에서 http://127.0.0.1:8002/ai-workbench 를 연다. 서버 터미널은 열어 둔다. 종료는 Ctrl+C다.

1. 질문을 입력한다. 예: `Butter 그래미 수상 기록은?`
2. 실행 방식을 선택하고 `질문 실행`을 누른다.
3. 답변·근거·과정을 확인한다. 실제 AI 설정이 없으면 `저장 자료 확인` 모드로 연결만 확인할 수 있다.
4. 결과 JSON 저장 또는 화면 인쇄로 증거를 보관한다. JSON에는 입력 질문이 포함되므로 개인정보를 입력하지 않는다.

새 컴퓨터에서는 먼저 `python -m venv .venv`, `.\.venv\Scripts\python.exe -m pip install -r requirements.txt`가 필요하다. 자동 검사에는 별도로 httpx가 필요하다. Python 3.10 문법 검사와 현재 Python 3.13 환경의 실행 검사를 구분한다.

## 윤님과 연결할 요청 형식

`POST /api/ai/run`:

```json
{"question":"Butter 그래미 수상 기록은?","mode":"agent"}
```

응답은 `result`, `events`, `data_scope`다. `result`에는 `answer`, `evidence`, `run_id`, `status`, `human_review`, `citation_check`가 있다. `events`는 관찰 가능한 실행 이력이며 내부 추론은 포함하지 않는다. `GET /api/ai/config`는 키 자체 대신 설정 여부만 반환한다.

- 입력 오류·빈 질문: HTTP 422
- 실제 AI 설정 누락: HTTP 503
- 동시 실행 중: HTTP 429
- 로컬 외 요청·다른 출처의 요청: HTTP 403
- 실행 중 API 오류: HTTP 200의 `result.status=failed`. 화면에서 실패로 표시하고 파일에 남긴다.

## 기록과 제한

매 실행은 `experiments/heum_agent/runs/실행ID/`에 JSON·JSONL·Markdown·HTML 4개 파일로 저장된다. API와 CLI는 같은 실행 함수를 사용한다. 인용 근거와 검색됐지만 인용하지 않은 자료를 구분해 표시한다.

실제 AI 요청은 기본적으로 비활성이고 서버 환경 변수로 켠다. 현재 로컬 전용이며, Render에서 사용하는 공개 기능으로 배포하기 전 팀 인증·비용 제한 등을 구현해야 한다. 근거 번호 존재 검사는 문장 사실성 검증이 아니다. 모든 결과의 사람 검토 상태는 대기다.

## 개발 기록

2026-12-02: 기존 CLI 실행 코드를 공유 함수로 분리하고, 서버 요청 경로·질문 화면·실행 결과 및 다운로드를 연결했다. 검사 결과는 `docs/evidence/heum-ai-workbench-checks.txt`에 기록한다. 실제 웹 UI에서 새 유료 AI 호출은 아직 미확인이다. GitHub 반영은 사용자 확인 후 진행한다.
