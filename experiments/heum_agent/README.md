# 흠 · BTS 근거 조사 에이전트 실습

2026-12-02 수업의 Agent·LLM 서비스와 실행 history 기록을 기존 BTS 프로젝트에 적용하는 첫 실습입니다.
흠의 H-06 근거 검색, H-09 후보와 근거 연결, H-12 저장 자료 데모를 시작하는 단위입니다.

## 세 가지 실행 방식

| 모드 | 자료와 도구를 고르는 주체 | 실제 LLM 호출 |
| --- | --- | --- |
| demo | 프로그램의 고정 절차 | 없음. 오프라인 도구·기록 확인용 |
| agent | LLM이 두 조회 도구 중 선택하고 결과를 받아 반복 | 있음. API 키·사용 가능한 모델 필요 |
| llm | 프로그램이 키워드로 근거를 찾고 LLM에 전달 | 있음. 단어 검색을 결합한 초기 근거 답변 서비스 |

자료는 `server/evidence.json`을 그대로 읽습니다. 파일에 적힌 확인일의 저장 기록이며 실시간 사실 확인이 아닙니다.
현재 차트 자동 수집·변화 탐지, BERT, 벡터 검색, DB 이력, 웹 통합은 후속 작업입니다.

## 1. 먼저 오프라인 실행

Windows 11의 VS Code에서 **저장소 루트 폴더**를 열고 PowerShell 터미널에서 실행합니다.
Python 3.10 이상의 표준 라이브러리만 사용하며 추가 패키지 설치가 없습니다.

```powershell
python experiments/heum_agent/lab.py --mode demo --question "Butter 그래미 수상 기록은?"
```

예상 결과는 `Mode: demo`, `Status: completed`, `History: ...`와 저장 자료의 답변입니다.
표시된 History 폴더의 `submission.html`을 열면 입력·결과·도구 호출 순서를 볼 수 있습니다.
상단의 인쇄 버튼에서 PDF로 저장할 수 있습니다. 이 결과는 실제 LLM 호출 증거로 제출하지 않습니다.

## 2. 실제 Agent 실행

먼저 아래 두 환경 변수를 **본인 PC에서** 설정합니다. 키는 채팅·스크린샷·GitHub에 넣지 않습니다.
키 입력은 PowerShell 창에 보이지 않게 받습니다. 설정 명령과 실행 명령은 별도로 실행합니다.

```powershell
$agentKey = Read-Host "OpenAI API key" -AsSecureString
$env:OPENAI_API_KEY = [System.Net.NetworkCredential]::new('', $agentKey).Password
Remove-Variable agentKey
$env:OPENAI_MODEL = Read-Host "사용 가능한 모델 ID (수업 예시 gpt-6-luna, 계정 접근 확인 필요)"
```

```powershell
python experiments/heum_agent/lab.py --mode agent --question "Butter 그래미 수상 기록은?"
```

최대 5회 모델 응답을 받습니다. 모델은 도구를 호출하지 않고 답할 수도 있으므로 실제 `trace.jsonl`을 확인합니다.
도구 호출 없이 답했다면 도구 선택 사례를 입증한 것으로 기록하지 않습니다.
HTTP 오류나 키·모델 누락은 `failed`로 기록합니다. 데모 결과로 바꿔 성공처럼 표시하지 않습니다.

## 3. LLM 서비스와 비교

```powershell
python experiments/heum_agent/lab.py --mode llm --question "Butter 그래미 수상 기록은?"
```

LLM 모드와 agent 모드에서 같은 질문을 사용하고, 근거 ID·답변·도구 선택·사용량·실패를 비교합니다.
키워드 검색에 한계가 있으므로 유사 표현을 이해하는 벡터 검색은 이후 개선 대상으로 기록합니다.
추가 질문 예시는 `Dynamite 그래미 기록은?`, `등록 자료에 없는 곡의 순위는?`입니다.
차트 자료가 없는 현재 저장본에서는 정확한 순위 답변을 제공한다고 주장하지 않습니다.

## 자동으로 남는 기록

실행마다 `runs/날짜_시각_고유ID` 폴더가 생깁니다.

| 파일 | 담기는 내용 |
| --- | --- |
| trace.jsonl | KST 시각, 프롬프트·도구 정의, 선택 도구·입력·출력, 오류, 검사 결과 |
| result.json | 모드, 모델, 데이터 해시, 답변, 근거, 실행·검토 상태 |
| submission.md | Notion·Google Docs에 복사할 실행 기록 |
| submission.html | 브라우저로 열어 캡처하거나 PDF로 저장할 기록 |

모델 내부 추론은 제출 로그에 저장하지 않습니다. 보이는 질문·응답·도구 실행 증거를 기록합니다.
실제 API 호출의 전체 채팅 이관 기능은 없으며, 개발 대화 발췌는 `../../docs/heum-agent-20261202.md`에 별도로 기록합니다.
실행 로그는 질문을 포함하므로 기본적으로 Git에서 제외됩니다. 공개 전 검토한 수업용 예시만 제출 폴더에 복사합니다.

## 검사와 한계

```powershell
python -m unittest discover -s experiments/heum_agent -p "test_*.py" -v
```

자동 검사는 도구 경계·출처 ID·반복 상한·오류·로그 저장을 확인합니다.
근거 ID가 맞아도 문장의 뜻·수치·날짜가 맞는지는 별도 사람 검토가 필요합니다.
모든 실행은 `human_review=pending`으로 끝나고 게시·승인 도구는 제공하지 않습니다.
합성 모델 응답을 쓰는 회귀 테스트는 실제 LLM 평가와 구분합니다.

구현 기준은 [OpenAI 함수 호출 문서](https://developers.openai.com/api/docs/guides/function-calling)입니다.
실행 환경의 Python 버전과 실제 확인한 범위는 제출 기록을 참조하세요.
