"""공동 PostgreSQL(GCP Cloud SQL) 연결 확인.

사용: 프로젝트 폴더에서  .\\.venv\\Scripts\\python.exe scripts\\check_database.py
.env의 DATABASE_URL을 읽습니다. 주소·계정·비밀번호는 화면에 출력하지 않습니다.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from server import database  # noqa: E402  (server 패키지가 .env를 먼저 읽습니다)


def main():
    result = database.status(timeout=10)
    if not result["configured"]:
        print("DATABASE_URL이 비어 있습니다. .env에 값을 넣은 뒤 다시 실행하세요.")
        return 2
    if not result["connected"]:
        print(f"연결 실패 ({result['error']})")
        print("확인: ① 내 IP가 GCP 승인된 네트워크에 있는지 ② 비밀번호 기호를 %로 바꿨는지 ③ DB 이름이 bts_trio인지")
        return 1
    print(f"연결 성공: PostgreSQL {result['server_version']}")
    print(f"bts_trio 표 {result['schema_tables']}/{len(database.TABLES)}개 확인")
    if not result["schema_ready"]:
        print("표가 모자랍니다. db/postgresql/001_bts_trio_schema.sql 실행 여부를 확인하세요.")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
