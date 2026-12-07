# 홈 화면과 API 검수

## 보관한 변경

- `src/research.jsx`: API 응답에 15초 제한을 적용하고, evidence/search 응답 구조를 확인합니다. 요청 종료·화면 전환 때 타이머와 요청을 정리하고, 취소된 요청의 응답은 반영하지 않습니다. 기존 404와 503 상태는 구분합니다.
- `src/topic-data.js`: 예시 자료와 ID가 없는 항목은 실제 검색 결과와 출처 집계에서 제외합니다.
- `src/home-lower.jsx`: 출처 이름뿐 아니라 URL도 공식 채널 분류에 사용합니다.
- `AGENTS.md`: 로컬 작업, GitHub 업로드, main 병합의 사용자 승인 범위를 구분합니다.

## 자동 검사

```powershell
cd C:\workspace\bts-trio
node --test experiments/home-service-checks.test.mjs experiments/research-api.test.mjs experiments/music-catalog.test.mjs experiments/era-window-reading.test.mjs
node scripts/test_knowledge_search.mjs
npm run build
```

2026-12-04: 자동 검사 27개와 검색 질의 8개, 프로덕션 빌드 통과. API 검사는 실제 hook의 코드를 실행하되 네트워크·타이머·React 상태 전달을 제어하여 오류·취소·시간 초과를 재현합니다. 실제 브라우저나 서버 통합을 대신하는 검사는 아닙니다.

## 선택적 브라우저 오류 재현

빌드 후 `node experiments/prepare-home-api-fixture.mjs`를 실행하고 `npm run preview -- --host 127.0.0.1 --port 8767`로 엽니다.

- `/qa-fixture.html?scenario=failed#home`: 503 응답
- `/qa-fixture.html?scenario=malformed#home`: 잘못된 응답 구조
- `/qa-fixture.html?scenario=empty#home`: 빈 근거 목록
- `/qa-fixture.html?scenario=timeout#home`: 15초 동안 응답하지 않는 요청

이 도구는 로컬 빌드 산출물에만 테스트 페이지를 만듭니다. 검수 후 반드시 `npm run build`를 다시 실행하여 테스트 페이지를 제거한 뒤 배포합니다. 2026-12-04에는 브라우저의 로컬 미리보기 연결 실패로 이 페이지의 실제 UI 검수는 완료하지 못했습니다.

## 삭제한 임시 파일

과거 화면 캡처 5개, 적용 완료된 좌측 패널 미리보기 스크립트와 패치, 현재 구현과 맞지 않는 2026-12-03 HTML 검수 보고서 등 8개를 정리했습니다. 서비스 소스, 데이터, 현재 기능 검사는 유지했습니다.
