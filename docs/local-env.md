# PC에서 키를 한 번 입력해 두기

프로젝트 루트의 `.env`에 본인이 직접 키를 넣습니다. 실제 키는 채팅에 보내지 않습니다.
값이 비어 있는 `.env.example`만 팀 코드에 포함하고 `.env`는 각 PC에서 따로 관리합니다.
`.env` 파일은 일반 텍스트이므로 GitHub·Drive 제출 폴더에 올리지 않습니다.

## 처음 한 번

프로젝트 폴더에서 라이브러리를 설치합니다.

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

`.env`가 없으면 `.env.example`을 복사합니다. 이미 있으면 덮어쓰지 않습니다.
VS Code에서 프로젝트 루트의 `.env`를 열어 아래 항목을 직접 채우세요.

```dotenv
OPENAI_API_KEY=본인의_실제_키를_여기에_직접_입력
OPENAI_MODEL=gpt-6.1-terra
BTS_TRIO_ENABLE_AI=1
```

위 키 자리 문구는 예시입니다. 실제 키는 PC의 파일 안에서만 입력합니다.
Supabase의 주소와 서버 키는 실제 해당 기능을 사용할 때만 둘 다 채웁니다.
`DATABASE_URL`은 팀 공동 PostgreSQL(GCP Cloud SQL) 주소입니다. `scripts/check_database.py`로 연결을 확인합니다.
입력만으로 기존 SQLite 저장 위치가 바뀌지는 않습니다.
비밀번호의 `$`나 `#` 등을 그대로 보존하려면 해당 값을 작은따옴표로 감싸세요.
값의 `${...}`는 자동 치환하지 않습니다.

## 실행과 확인

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\start-preview-ai.ps1
```

`.env`가 있으면 키 입력 질문 없이 서버가 파일을 읽습니다.
이 명령은 사용자가 AI 실행을 요청한 것으로 보고 이번 서버에 AI 사용을 켭니다.
일반 `start-preview.ps1`은 `.env`의 BTS_TRIO_ENABLE_AI 값을 그대로 따릅니다.
`-KeyFromClipboard`를 명시하면 예전의 수동 키 전달 경로를 사용합니다.

이미 같은 포트에 서버가 있으면 새로 실행하지 않고 안내합니다.
기존 서버에 새 설정이 자동 반영되지는 않습니다. 본인이 시작한 서버만 종료한 뒤 다시 실행하세요.
접속 주소의 설정 확인은 키 유무만 검사하며 실제 API 인증 성공은 요약 실행으로 확인해야 합니다.
실제 요약에는 API 이용료가 발생할 수 있습니다.

## 팀원과 배포 서버

실제 환경 변수 > 로컬 `.env` 순서로 적용합니다.
배포 서버는 서비스의 환경 변수 설정에 비밀값을 넣습니다.
`.env`는 Docker 빌드에도 제외했습니다.
파일은 서버 모듈을 처음 읽을 때 로드하며 상위 폴더의 다른 `.env`는 찾지 않습니다.
키 값은 로그·화면·응답에 출력하지 않습니다. 비밀 파일 내용을 캡처해 공유하지 않습니다.

## 확인 범위

가상 키로 UTF-8 BOM 파일, 특수문자 보존, 기존 환경 변수 우선, 다른 폴더 탐색 방지를 검사합니다.
실제 사용자의 키를 읽어 옮기거나 대신 저장한 것은 아닙니다.
