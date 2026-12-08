# 승인 기사 게시와 Render 웹 요약

2026-12-08 사용자 흠이 기존 그래미 기사 원본의 승인과 웹 게시, Render 요약 활성화를 요청했다. 승인한 고정 글과 매번 생성하는 요약은 별개다. 새로운 요약은 사람 검토 전이다.

## 웹에서 보는 곳

- 승인 기사: https://bts-trio-preview.onrender.com/#reports?tab=approved
- 메뉴: 보도·분석 리포트 → 승인 기사. 기사 세 문단과 공식 원문 링크를 표시한다.
- AI 요약: 홈에서 G-02 등 구체적인 근거를 검색 → 전체 검색 결과 → AI로 요약하기. 또는 https://bts-trio-preview.onrender.com/#search?q=G-02

기사 원본: [승인 기록과 본문](daily/2026-12-08/grammy-article-draft.md). 사용자의 대화 승인을 `explicit_user_chat`으로 표시했다. 운영 DB 전체 reviews나 다른 팀 자료를 승인으로 바꾸지 않는다. 승인 기사는 Git에서 관리하는 공개 가능한 JSON이며 GCP 기사 표에 저장했다고 주장하지 않는다.

## 안전하게 준비한 동작

기존 팀 미리보기 로그인에 성공한 요청만 Render AI 요약을 사용할 수 있다. 추가 활성화 설정이 없으면 원래 PC 전용 제한을 유지한다. 비로그인·다른 사이트에서 보낸 요청을 거부한다. 일반 연구용 작업대와 승인 API는 PC 전용 상태를 유지한다.

한 번에 한 요약만 처리한다. 서버 프로세스당 분당 6회·시간당 30회로 제한하고, 같은 질문·자료·모델의 성공한 요약을 최대 10분 재사용한다. 서버 재시작·여러 프로세스에서는 한도가 새로 적용되므로 계정 전체 요금 상한을 보장하지 않는다. 공급자의 기존 한도도 별도로 적용된다.

입력은 검색 순서의 앞 12개 자료, 공개 필드별 최대 1200자로 제한하고 화면에 사용한 근거 수를 알린다. 출력 한도는 기존 2000토큰을 유지한다. 기사 제목은 사실 인증으로, 영상 제목은 영상 전체 분석으로 취급하지 않는다. 제공한 근거에 없는 번호가 나오면 답변을 보류한다. 요약 성공은 사람 승인이 아니다.

## Render에 한 번 설정할 값

설정 원본은 기존 Render 서비스의 Dashboard Environment다. 이번 변경은 render.yaml에 비밀값을 추가하지 않는다. 기존 DATABASE_URL·팀 접속 비밀번호·다른 환경 변수는 보존한다.

| 이름 | 넣을 값 |
|---|---|
| OPENAI_API_KEY | 사용자가 허용한 기존 OpenAI 키. 채팅·Git에 보내지 않음 |
| OPENAI_MODEL | 앞선 PC 시험에 성공한 .env의 모델 이름 |
| BTS_TRIO_ENABLE_AI | 1 |
| BTS_TRIO_ENABLE_HOSTED_AI | 1 |

변수 이름과 값의 양끝 따옴표를 구분한다. Save and deploy 또는 새 코드를 포함해야 하면 Save, rebuild, and deploy로 적용한 뒤 실제 배포 결과를 확인한다. Save only는 저장만 하므로 즉시 활성화됐다고 판단하지 않는다.

현재 연결된 Render 도구는 서비스 목록이 비어 있고, 브라우저 관리 페이지는 로그아웃 상태다. 접근 가능한 관리 계정 로그인과 실제 변수 존재·새 배포·운영 config·실제 웹 요약 성공은 이 준비 시점에 미확인이다. 활성화 스위치만으로 완료를 주장하지 않는다.

공식 설정 근거(직접 읽음): https://render.com/docs/configure-environment-variables.md

기존 결과 보고서: https://docs.google.com/document/d/16pCNyLlXN9xbUu-I4gQPF0384gxJAHwD0oUb4oWomHA/edit
