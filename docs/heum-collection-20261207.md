# 12월 7일 흠 자동 수집 복구

## 무엇이 멈췄는가

최근 예약 수집은 `ModuleNotFoundError: No module named 'dotenv'`로 뉴스·영상·음악 수집을 시작하기 전에 실패했다. 설정 파일을 읽는 도구인 python-dotenv가 실행 환경에 설치되지 않은 것이 원인이다.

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

## 남은 부분과 배포 구분

PC의 기존 설정을 이용한 GCP 직접 연결은 OperationalError로 실패했다. 연결 문자열이나 비밀값은 출력하지 않았다. Cloud SQL Studio를 통한 반영 전 미리보기 SQL과 자료 갱신 SQL을 준비했지만 새 로그인 화면이 나와 아직 실행하지 않았다.

반영 대상은 음악·기사·영상 303건이다. 기존 자료 ID가 있으면 중복 추가하지 않고 기존 이력 규칙으로 갱신한다. 참고 근거·검토·초안을 직접 수정하거나 자료를 삭제하지 않는다. 기사 본문이나 가사는 수집하지 않는다.

현재 운영 DB의 기존 276개와 새 수집 색인 303개는 같은 집계가 아니다. DB 반영 뒤 수치와 웹의 `data_source`를 다시 확인해야 한다.

이번 수정은 수집 실행 설정과 자료 갱신이다. 웹 서버 코드가 바뀐 것은 아니다. Render 관리 계정에서는 대상 서비스를 찾지 못했으므로 새 배포를 했다고 기록하지 않는다. DB 새 자료를 웹이 조회하면 별도 서버 배포가 필요 없는지 실제 응답으로 확인한다.

다음 예약 실행 성공·실패 재시도 기록·운영 DB 자동 갱신까지 모두 검증되기 전 H-04 전체를 완료로 바꾸지 않는다.

## 관련 자료

- 작업 반영 기준: [흠 운영 기준](heum-operation-policy.md)
- 업무분담표: https://drive.google.com/file/d/1M_GtSkM-WDmHbs3mv07Nk8E-tOfap5lv/view
- 인계 Word: https://drive.google.com/file/d/1z16JkzAHFWbxrBBDXImG_lk1C2YuqzFS/view
- 산출물 ZIP: https://drive.google.com/file/d/1TItQLom4MDcNFB6emjkP3poDjgAYk-pP/view

비밀번호·API 키·운영 DB 파일·기사 전문은 Git에 넣지 않는다.
