# BTS_TRIO 공동 PostgreSQL 자료함 만들기

세 사람이 공유하는 자료함(DB)의 표와 연결 규칙을 만드는 파일입니다.
설계 명령문(DDL)만 준비한 것이며, 실행 전에는 실제 팀 DB가 생기지 않습니다.
기존 SQLite 작업실을 이 DB로 바꾸는 서버 수정과 자료 이전은 별도 작업입니다.

## 실행 순서

1. 관리자가 개발용 PostgreSQL DB 하나를 만듭니다. DB 이름 예: bts_trio.
2. 그 DB의 SQL 실행창에서 001_bts_trio_schema.sql 전체를 실행합니다.
3. 같은 개발 DB에서 002_verify_rollback.sql을 실행합니다.
4. PASS 안내가 나오고 오류가 없으면 검사용 임시 자료는 마지막 ROLLBACK으로 취소됩니다.
5. 실제 팀원을 등록하고 서버 저장 코드를 연결한 뒤, 서로 다른 PC에서 저장·조회합니다.

명령 실행 도구(psql)가 설치돼 있으면 이 폴더에서 아래 명령을 쓸 수 있습니다.
사용자 이름과 접속 주소는 실제 값으로 바꾸세요. 비밀번호는 명령이나 파일에 적지 않습니다.

```powershell
psql -X -W -h localhost -U postgres -d bts_trio -v ON_ERROR_STOP=1 -f .\001_bts_trio_schema.sql
psql -X -W -h localhost -U postgres -d bts_trio -v ON_ERROR_STOP=1 -f .\002_verify_rollback.sql
```

예상 결과는 첫 파일의 COMMIT과 둘째 파일의 PASS 안내 및 ROLLBACK입니다.
기존에 같은 표가 있으면 첫 파일은 오류가 납니다. 오류 후 SQL 창에서 ROLLBACK을 실행하고
기존 구조를 확인하세요. DROP, TRUNCATE 또는 강제 덮어쓰기로 해결하지 않습니다.
테스트 파일이 실패해도 같은 방식으로 ROLLBACK합니다.
가상 검사에 쓴 자동 번호에는 빈 번호가 남을 수 있지만 실제 자료를 지우지 않습니다.

## 무엇을 저장하나요?

| 표 | 쉬운 뜻 |
|---|---|
| team_members | 세 사람의 담당과 확인자 번호 |
| records | 기사·영상·음악·차트 자료의 현재 값 |
| record_versions | 자료가 바뀌기 전의 값 |
| drafts | 근거를 붙인 초안. 수정할 때 새 번호 사용 |
| draft_sources | 초안이 사용한 자료와 버전 |
| reviews | 원문과 초안에 대한 사람의 승인·수정 요청·반려 |
| candidates, candidate_sources | 더 조사할 대상과 근거 |
| jobs | 수집·분석 실행과 중복 실행 방지 번호 |
| audit_log | 자료·검토 작업의 기록 |

수집 자료는 JSON 형식(jsonb)으로 보존합니다.
기사 전문·가사·비밀번호·API 키는 저장하지 않고 제목·출처·짧은 기록을 저장하세요.
URL 모양 검사나 근거 번호는 내용의 참·거짓 인증이 아닙니다.

## 승인과 변경 규칙

- 원문과 초안을 따로 승인합니다. 원문 승인에는 출처 주소와 짧은 확인 구절이 필요합니다.
- 두 승인이 있고, 초안이 현재 버전의 자료를 사용할 때만 exportable_drafts에 나옵니다.
- 나중에 수정 요청·반려가 들어오거나 자료가 바뀌면 완료본 조회에서 빠집니다.
- 검토를 시작한 초안은 근거를 덧붙이지 않습니다. 초안 수정은 새 번호로 만듭니다.
- 과거 버전·초안·검토·감사 기록은 일반 UPDATE/DELETE가 차단됩니다.
- 다른 행의 상태를 단순 CHECK로 검사하지 않고 참조 연결(FK), 처리 규칙(trigger), 조회 규칙(view)을 사용했습니다.

## 세 사람의 접속과 권한

한 명이 DB를 관리하고, 프로그램 서버가 이 DB에 연결하는 방식을 권장합니다.
각자의 로그인과 읽기·쓰기 권한은 관리자가 별도로 설정해야 합니다.
team_members는 로그인 계정이 아니며 이 표의 이름만으로 본인 인증이 되지 않습니다.
서버는 로그인한 사람에게 맞는 reviewer_id를 넣어야 합니다.
현재 스크립트는 비밀번호·접속 사용자·로그인 화면을 만들지 않으며 PUBLIC 접근을 허용하지 않습니다.

예를 들어 이미 별도로 생성한 신뢰된 서버 역할이 bts_trio_app이면,
관리자는 다음 권한을 검토해 별도로 부여할 수 있습니다. 세 팀원 모두에게 관리 계정을 주지 않습니다.
아래는 주석 예시이며 자동 실행되지 않습니다.

```sql
-- GRANT USAGE ON SCHEMA bts_trio TO bts_trio_app;
-- GRANT SELECT ON ALL TABLES IN SCHEMA bts_trio TO bts_trio_app;
-- GRANT INSERT, UPDATE ON bts_trio.records, bts_trio.candidates, bts_trio.jobs TO bts_trio_app;
-- GRANT INSERT ON bts_trio.record_versions, bts_trio.drafts, bts_trio.draft_sources,
--   bts_trio.reviews, bts_trio.candidate_sources, bts_trio.audit_log TO bts_trio_app;
-- GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA bts_trio TO bts_trio_app;
```

이 역할은 신뢰된 서버용이며 세 사람의 화면·브라우저에 공유할 관리자 비밀정보가 아닙니다.
서버가 임의의 reviewer_id나 과거 버전을 넣지 않도록 별도 인증·요청 검증이 필요합니다.
DB 소유자와 관리자까지 막는 변조 방지 장치는 아닙니다.

## 현재 코드와 연결할 때 주의

현재 ResearchStore는 SQLite SQL과 JSON body를 사용합니다.
이 DDL은 이름만 바꿔 끼우는 파일이 아니며 PostgreSQL 저장 어댑터가 필요합니다.
해시는 PostgreSQL의 jsonb 표기로 계산하므로 Python json.dumps 기반 옛 해시를 복사하면 안 됩니다.
옛 자료와 사람 검토 이력을 백업하고 매핑해 옮기는 절차가 필요합니다.
기존 public.bts_evidence나 docs/supabase_research_draft.sql의 표는 변경하지 않습니다.
Supabase 전용 로그인·공개 API 정책이나 자동 실시간 갱신은 이 파일에 포함하지 않습니다.

## 실제 검사 결과

2026년 12월 4일, 별도 임시 PostgreSQL 19.0 엔진(PGlite 0.6.1)에서 두 SQL을 실행했습니다.
표 10개 생성, 승인 전 차단, 원문만 승인한 경우 차단, 두 승인 후 허용,
최신 수정 요청 반영, 같은 자료 중복 버전 방지, 자료 변경 후 재검토,
초안·검토 기록 덮어쓰기 차단, 검토 후 근거 추가 차단을 통과했습니다.
검사 자료의 ROLLBACK과 DDL 재실행 실패 시 기존 구조 보존도 확인했습니다.
별도 PostgreSQL 구문 분석기(pglast) 검사도 통과했습니다.
자세한 실행 환경은 verification_result.json에 기록했습니다.
일반 PostgreSQL 15~18 설치 서버와 실제 팀 서버에서 실행한 결과는 아닙니다.
기존 앱의 PostgreSQL 연결·세 PC 동시 접속은 아직 검사하지 않았습니다.

## GCP Cloud SQL 적용 기록 (2026-12-04)

| 항목 | 값 |
|---|---|
| 인스턴스 | `bts-trio-db` · PostgreSQL 18.6 · asia-northeast3(서울) · 공유 코어 |
| 데이터베이스 | `bts_trio` |
| 접속 | 공개 IP + 승인된 네트워크(팀원 PC·배포 서버 IP) · SSL 연결만 허용 |
| 서버용 계정 | `bts_trio_app` · cloudsqlsuperuser 제외 · NOCREATEROLE NOCREATEDB · 위 GRANT 목록만 부여 |

- Cloud SQL Studio에서 001 실행 후 표 10개·뷰 2개·트리거 10개를 확인했습니다.
- 002는 오류 없이 끝났고 ROLLBACK 뒤 모든 표가 0행인 것을 확인했습니다.
  Studio는 NOTICE를 표시하지 않으므로 PASS 문구는 화면에서 확인하지 못했습니다.
- 콘솔에서 만든 사용자는 cloudsqlsuperuser와 CREATEROLE·CREATEDB가 자동으로 붙습니다.
  서버용 계정은 `postgres`로 아래를 실행해 권한을 줄였습니다.

```sql
REVOKE cloudsqlsuperuser FROM bts_trio_app;
ALTER ROLE bts_trio_app NOCREATEROLE NOCREATEDB;
-- 이어서 위 '세 사람의 접속과 권한'의 GRANT 목록을 실행
```

공개 IP·비밀번호·`DATABASE_URL` 값은 이 저장소에 적지 않습니다.

## 서버에서 연결 확인

`.env` 또는 배포 환경 변수에 `DATABASE_URL`을 넣고 아래를 실행합니다.

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe scripts\check_database.py
```

- 성공하면 `연결 성공`과 `bts_trio 표 10/10개 확인`이 나옵니다.
- 서버 실행 중에는 `/api/db/status`로도 확인합니다. 배포 서버에서는 팀 비밀번호 뒤에 있습니다.
- 주소·계정·비밀번호와 오류 원문은 출력하지 않고 오류 종류만 보여 줍니다.
- `sslmode`를 적지 않으면 `require`로 접속합니다.
- 이 연결 코드는 기존 SQLite 저장소(ResearchStore 등)를 바꾸지 않습니다. 저장 어댑터는 별도 작업입니다.

## 공식 참고 자료

- 제약 조건: https://www.postgresql.org/docs/15/ddl-constraints.html
- 처리 함수: https://www.postgresql.org/docs/15/sql-createfunction.html
- 실행 도구: https://www.postgresql.org/docs/15/app-psql.html
