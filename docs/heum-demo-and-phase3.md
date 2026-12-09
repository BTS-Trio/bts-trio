# 공동협업 시연 준비와 프3 확장 설계

2026-12-09 작성. 시연 구성안이며 발표 날짜·팀 역할의 최종 합의는 별도 확인 대상이다.

## 10분 시연 순서

| 시간 | 보여줄 내용 | 설명과 확인 기준 |
|---|---|---|
| 0:00~1:00 | 탐사 질문·시스템 구조 | 자료 수집→검색→근거 대조→초안→사람 승인 |
| 1:00~2:30 | G-02 검색·근거 상세 | 곡명·부문·후보/수상 표현·공식 링크 확인 |
| 2:30~4:00 | AI 탐사 레이더 | 차트 후보와 이전/현재 주차 근거, DB/파일 출처 구분 |
| 4:00~5:30 | AI 요약 | 근거 ID와 내용 대조. API 비용 가능성을 먼저 설명 |
| 5:30~7:00 | 검토용 초안·승인 차단 | 미검토 초안은 내보내기 제한. 정해진 형식의 초안과 AI 요약 구분 |
| 7:00~8:00 | 기존 승인 기사 | 과거 기록 기사임을 설명하고 문장별 출처 표시 |
| 8:00~9:00 | 실행·검사 기록 | 자동 수집의 비교 수와 검증 완료 수를 구분 |
| 9:00~10:00 | 한계와 프3 | BERT 모델·평가 자료 없음, 팀 승인·원문 검토·권한 검사 잔여 |

화면 링크:
- https://bts-trio-preview.onrender.com/#search?q=G-02
- https://bts-trio-preview.onrender.com/#radar
- https://bts-trio-preview.onrender.com/#proof?q=G-02
- https://bts-trio-preview.onrender.com/#reports?tab=approved

## 인터넷 연결이 없을 때

실행 위치: C:/workspace/bts-heum-current 의 VS Code 터미널. Node 의존성과 Python 패키지가 미리 설치돼 있어야 한다. 기존 로컬 검사 런타임은 별도 폴더에 있으므로 새 PC에서 그대로 실행된다고 가정하지 않는다.

1. python -m scripts.check_heum_delivery
2. python -m scripts.check_heum_api
3. node --test scripts/test-radar-evidence.mjs

이 검사들은 저장 파일·임시 SQLite를 사용한다. 외부 연결 없는 웹 전체 시연·운영 로그인·동영상 재생 성공을 보장하지 않는다. 오프라인에서는 실제 AI 요약·원문 열기를 실행한 것처럼 설명하지 않는다.

## 프3 데이터 타임머신 설계

질문: “특정 날짜에 우리가 확보했던 자료만으로 당시 차트 변화와 기사 근거를 재현할 수 있는가?”

두 날짜를 분리한다. event_date/week는 사건·차트의 기준일이고, saved_at/collected_at는 프로젝트가 확보한 시각이다. 과거 날짜를 선택했는데 나중에 수정된 현재 자료를 보여주지 않는다.

| 기능 | 저장·조회 방법 | 검수 기준 |
|---|---|---|
| 과거 자료 | record_versions에서 선택 시각 이전 마지막 revision | 이후 버전이 섞이지 않음 |
| 차트 주차 | 기록의 week·차트·국가·곡 ID로 조회 | 누락 주차를0위로 채우지 않음 |
| 당시 초안 | draft_sources의 record_revision 사용 | 현재 근거로 과거 초안을 조용히 갱신하지 않음 |
| 과거 검토 상태 | 해당 버전에 연결된 reviews 중 선택 시각 이전 기록 | 최신 승인을 과거에 소급하지 않음 |
| 근거 부족 | 저장 이력이 없는 기간은 확인 불가 | 보간·추정 결과를 실제 순위로 표현하지 않음 |

자료 확보 가능성: 현재 파일·DB의 보유 기간만 재현 가능하다. Billboard 등 원문 접근 제한이 있는 자료는 수집 권한과 이용 조건을 먼저 확인한다. 수집이 시작되기 전 모든 날짜의 기록을 자동 확보했다고 표현하지 않는다. 공식 출처의 장기 주차 자료와 확보 시각이 부족하면 프3 완성으로 처리하지 않는다.

현재 PostgreSQL 10개 표에 record_versions·draft_sources·reviews가 있으므로 신규 운영 표 생성 없이 조회 설계를 시작할 수 있다. 제안 API는 GET /api/history/records/{id}?as_of=시간 이며 아직 구현된 경로가 아니다. 화면은 날짜 선택→보유 자료 범위 안내→당시 근거·검토 상태→현재와 차이 비교 순서로 검토한다.

## BERT 대체 자료 조사와 평가 준비

수업의 감성 모델은 뉴스 진위 분류 모델로 쓰지 않는다. 외부 후보로 MoritzLaurer/mDeBERTa-v3-base-mnli-xnli의 모델 카드를 확인했다. 이 모델은 근거 문장과 주장 사이의 함의·중립·모순을 분류하는 NLI 모델이며 기사 진위 검증기로 승인한 것이 아니다. 한국어 BTS 기사 성능은 별도 평가가 필요하다. 현재 입력 하나를 분류하는 어댑터에 두 문장 NLI 모델을 그대로 연결하지 않는다.

모델 원문: https://huggingface.co/MoritzLaurer/mDeBERTa-v3-base-mnli-xnli

새 평가 준비 명령:
python -m scripts.evaluate_bert data/evaluation/bert-dataset-template.json --check-only --output docs/daily/2026-12-09/bert-evaluation-readiness.json

현재 정상적인 예상 결과는 blocked, accuracy=null 이다. 템플릿은 실제 정답 자료가 아니다. 모델 라벨 정의·사람이 확인한 정답·학습 자료와의 분리 확인이 있어야 실제 평가를 실행한다. 공개 뉴스 원문 전체·가사·개인정보·실제 인증값을 GitHub에 넣지 않는다.
