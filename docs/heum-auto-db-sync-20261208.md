# 흠 자동 DB 저장 준비

2026년 12월 8일 사용자 요청: 매번 수동 연결을 요청하지 않고 새 자료를 자동으로 GCP에 넣고 Render 웹에서 조회하기.

## 준비한 동작

기존 GitHub 수집 일정(한국 시간 오전 9시와 오후 6시)에 뉴스·영상·음악을 수집한다. 성공 또는 일부 성공 상태의 공개 메타정보와 팀 차트·그래미 기록을 검증하고, 새 자료와 바뀐 자료만 GCP의 records에 저장한다. 기존 DB 트리거가 변경 이력과 감사 기록을 남긴다. 삭제하거나 사람의 승인을 자동 생성하지 않는다.

한 번의 저장 묶음 안에서 같은 자료를 다시 조회해 비교한다. 불일치나 오류면 저장 묶음 전체를 취소한다. 일시적 접속 오류는 최대 세 번 시도한다. 실패 보고에는 오류 원문·주소·계정·비밀번호를 넣지 않는다. 수집 일부 성공과 DB 저장 성공, 사람 원문 승인을 서로 구분한다.

Render는 서버의 기존 DATABASE_URL로 DB를 읽는다. 자료만 바뀌면 새 코드 배포가 필요한 것은 아니다. DB를 사용하는 화면이 API를 다시 요청해야 하며, 기존 조회 캐시는 최대 60초다. 파일 전용 화면·로컬 미저장 코드·업무분담표·사람 검토 결과는 자동 저장 범위가 아니다.

## 실제 활성화 전 필요한 한 번의 연결 설정

GitHub 저장소 BTS-Trio/bts-trio의 자동 실행만 GCP 연결 인증을 받을 수 있도록 작업용 신원 연동(Workload Identity Federation)을 설정한다. 저장소 숫자 ID·소유 조직 ID와 main 실행 조건으로 제한한다. 특정 Cloud SQL에 대한 Cloud SQL Client 권한만 연결하고, DB 계정의 자료 저장·이력 기록 권한은 별도로 확인한다. 프로젝트 전체 관리자 권한을 주지 않는다.

연결은 실행 때 받는 임시 인증과 로컬 Cloud SQL Auth Proxy를 사용하도록 준비했다. 전체 인터넷 IP 허용이나 DB 외부 인증 해제를 하지 않는다. 장기 서비스 계정 키 파일을 발급하는 방법은 사용하지 않는다. DB 접속정보는 공개 코드 대신 GitHub 저장소의 비밀 설정에 둔다.

저장소 변수:

- GCP_WORKLOAD_IDENTITY_PROVIDER: 승인된 작업용 신원 제공자.
- GCP_SERVICE_ACCOUNT: Cloud SQL 연결용 서비스 계정.
- GCP_SQL_INSTANCE_CONNECTION_NAME: 대상 인스턴스 연결 이름.
- BTS_TRIO_DB_AUTO_SYNC: 실제 설정·첫 검사가 준비된 후 1로 활성화.

저장소 비밀 설정:

- BTS_TRIO_DATABASE_URL: 권한 범위를 확인한 DB 저장용 접속정보. 채팅·문서·코드에 실제 값을 쓰지 않는다.

GitHub 설정: https://github.com/BTS-Trio/bts-trio/settings/secrets/actions

권한 신규 부여와 비밀 설정 저장은 아직 실행하지 않았다. 이 단계는 사용자 최종 확인 후 진행한다. 한 번의 실제 자동 저장·재조회 성공과 Render 조회까지 확인한 뒤에만 전체 연결 완료로 보고한다.

## 코드와 검사

- scripts/sync_collected_to_db.py: 기본 미리보기, --apply로만 저장. 로컬 proxy 포트만 지정 가능.
- .github/workflows/update_news.yml: 기존 수집 뒤 선택적 인증·DB 저장·결과 보고 단계. 변수가 1이 아니면 미활성 상태를 명확히 표시한다.
- server/test_db_sync.py: 새 자료·변경·동일 자료 처리, 재조회 불일치 시 취소, 중복 ID 차단, 비밀정보 숨김, 일시 오류 재시도 검사.
- 인증 파일은 .gitignore와 .dockerignore에서 제외한다.

관련 로컬 검사 75개 중 73개 통과, 실제 테스트 DB가 필요한 2개는 건너뛰었다. Windows Python 3.13.17과 Python 3.10 문법 검사를 확인했다. 3.10.10 직접 실행은 미확인이다. GitHub 자동 실행과 실제 GCP 저장은 아직 미검증이다.

최신 main 7840f9d을 기존 흠 브랜치에 일반 merge로 통합했다. 앞선 단계의 자료 준비 수는 57개였고, 윤의 최신 main에 추가된 그래미 기록을 읽은 뒤 현재 준비 수는 차트 56개·그래미 3개로 59개다. 수치가 바뀐 이유는 입력 자료 변경이며 새 원문 검증 완료를 뜻하지 않는다.

## 현재 결과

로컬 자동 저장 구현·단위 검사 완료. GCP 콘솔의 기존 DB 인스턴스 접근은 가능하다. PC에서 DB 직접 연결은 앞서 실패했다. 현재 GCP 신원 연동 설정·GitHub 비밀 설정·최초 실제 저장·운영 웹 인증은 아직 확인하지 못했다. GitHub 반영 결과는 후속 PR 이력에서 확인한다. 실제 자동 저장·운영 배포·DB 쓰기·신규 권한 부여는 성공한 근거가 확보되기 전 완료 처리하지 않는다.

공식 근거:

- https://github.com/google-github-actions/auth
- https://docs.cloud.google.com/sql/docs/postgres/connect-auth-proxy
