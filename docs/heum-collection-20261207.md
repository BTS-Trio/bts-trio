# 12월 7일 흠 자동 수집 복구

## 무엇이 멈췄는가

당시 GitHub Actions의 임시 Python 3.11 실행 환경에서 `ModuleNotFoundError: No module named 'dotenv'`가 발생했다. 설정 파일을 읽는 도구(python-dotenv)를 설치하는 실행 단계가 빠진 것이 원인이다. 사용자 PC의 설치 누락을 뜻하지 않는다. `requirements.txt`에 이름을 적어 두는 것과 실행 환경에 실제 설치하는 것은 다르다.

12월 7일 후속 확인에서 사용자 PC의 프로젝트용 Python 3.13.17에는 python-dotenv 1.2.4가 설치돼 있고 `import dotenv`도 성공했다. 이 도구는 `.env`의 설정값을 Python이 읽게 해 준다. 키를 암호화하거나 안전하게 보관해 주는 금고 자체는 아니다. 현재 코드가 이 도구를 불러오므로 실행 환경마다 설치가 필요하다.

실패 근거: https://github.com/BTS-Trio/bts-trio/actions/runs/47680946241

수정안 988fa69는 흠 브랜치에 있었지만 main에 없었다. 예약 실행은 main의 작업 설정으로 시작하기 때문에 흠 브랜치 파일을 가져오는 것만으로 실행 설정 자체가 바뀌지는 않았다.

## 만든 부분과 확인 결과

- 기존 수정안은 수집 전 `python -m pip install -r requirements.txt`를 실행한다. 이후 단계는 의존성 설치 성공 여부를 확인한다.
- 새 빈 Python 환경에서 네 수집 진입점 가져오기를 실행해 같은 dotenv 누락을 재현했다.
- 요구 패키지 설치 후 네 진입점 가져오기가 모두 성공했다. Windows의 실제 검사 Python은 3.13이며 3.10.10 직접 실행은 하지 않았다.
- 관련 뉴스·영상·음악·검색 검사 39개가 통과했다. 실제 수집 자료를 받은 뒤에도 다시 39개가 통과했다.
- GitHub Actions의 Python 3.11 실행에서 의존성 설치·뉴스·영상·음악·색인·자료 저장이 모두 성공했다.
- 실제 수집: 기사 76건, 영상 16건, 음악 발매 묶음 211개, 수록곡 142항목. 검색 색인은 303건이다. 수록곡은 전체 전곡 확보 완료를 뜻하지 않는다.
- HYBE 피드 조건에 맞는 항목 0건은 수집 실패와 구분한다. BANGTANTV는 15건을 받았고 이전 자료를 함께 보존한 영상 자료함은 16건이다.

성공 실행: https://github.com/BTS-Trio/bts-trio/actions/runs/47756416672

수집 결과 커밋: 2001a9e (흠 브랜치). 실제 PR·병합 결과는 아래 후속 기록과 GitHub에서 확인한다.

## DB 반영과 실제 웹 재검사

처음 PC 직접 연결은 OperationalError로 실패했다. 이후 사용자가 Cloud SQL Studio에 직접 로그인했고, 반영 전 조회에서 새 자료 34개·변경 29개·동일 240개를 확인했다. 한 묶음으로 저장하고 실패하면 취소하는 처리(transaction) 안에서 새 자료와 바뀐 자료 63개만 반영했다. 같은 자료 240개는 다시 쓰지 않았다.

반영 대상은 음악·기사·영상 303건이다. 기존 자료 ID가 있으면 중복 추가하지 않고 기존 이력 규칙으로 갱신한다. 참고 근거·검토·초안을 직접 수정하거나 자료를 삭제하지 않는다. 기사 본문이나 가사는 수집하지 않는다.

반영 뒤 같은 비교 조회에서 원본 303개·추가 필요 0개·변경 필요 0개·일치 303개를 확인했다. DB에는 음악 211개·뉴스 76개·영상 16개·기존 참고 근거 7개로 총 310개가 있다. 기존 276개보다 34개 늘었다.

운영 웹의 `/api/news`, `/api/videos`, `/api/music`에서 각각 76개·16개·211개와 `data_source: database`를 실제 확인했다. 음악 수록곡은 142항목이며 새 뉴스의 수집 날짜와 새 영상 ID도 확인했다. `/api/db/status`는 connected=true, schema_tables=10, schema_ready=true였다. 이는 API 자료 확인이며 화면의 모든 메뉴 검수는 아니다.

주의: 뉴스 응답의 개별 자료는 12월 7일 자료까지 반영됐지만, 응답 맨 위의 `last_updated`는 정적 자료 파일의 12월 3일 값을 유지했다. DB 자료와 수집 전체 상태의 표시가 섞이는 문제는 다음 웹 코드 검수에 남긴다. 사람의 원문 검토는 여전히 pending이다.

이번 단계는 수집 실행 설정과 자료 갱신이며 웹 서버 코드는 바꾸지 않았다. 새 DB 자료는 기존 실행 중인 웹이 조회했다. Render에 새 배포를 요청하지 않았다. 현재 연결된 Render 관리 계정에서는 대상 서비스를 찾지 못해 이후 웹 코드 배포에는 올바른 서비스 접근 확인이 필요하다.

다음 예약 실행 성공·실패 재시도 기록·운영 DB 자동 갱신까지 모두 검증되기 전 H-04 전체를 완료로 바꾸지 않는다.

## 관련 자료

- 작업 반영 기준: [흠 운영 기준](heum-operation-policy.md)
- 업무분담표: https://drive.google.com/file/d/1M_GtSkM-WDmHbs3mv07Nk8E-tOfap5lv/view
- 인계 Word: https://drive.google.com/file/d/1z16JkzAHFWbxrBBDXImG_lk1C2YuqzFS/view
- 산출물 ZIP: https://drive.google.com/file/d/1TItQLom4MDcNFB6emjkP3poDjgAYk-pP/view

비밀번호·API 키·운영 DB 파일·기사 전문은 Git에 넣지 않는다.
