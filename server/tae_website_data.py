import json
from pathlib import Path
from urllib.parse import urlsplit


SNAPSHOT = Path(__file__).resolve().parent.parent / "data" / "team" / "tae_website_20261204.json"


def valid_source_url(value):
    if not isinstance(value, str) or any(char.isspace() or char == "\\" for char in value):
        return False
    try:
        address = urlsplit(value)
        return bool(
            address.scheme in {"http", "https"}
            and address.hostname
            and address.username is None
            and address.password is None
        )
    except ValueError:
        return False


def load_website_records(path=SNAPSHOT):
    snapshot = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(snapshot, dict) or not isinstance(snapshot.get("records"), list):
        raise ValueError("웹사이트용 데이터 형식이 올바르지 않습니다.")

    records_by_id = {}
    for row in snapshot["records"]:
        if not isinstance(row, dict) or row.get("publication_status") != "포함":
            raise ValueError("공개 대상으로 표시한 자료만 사용할 수 있습니다.")
        fields = ("id", "title", "kind", "source")
        if any(not isinstance(row.get(key), str) or not row[key].strip() for key in fields):
            raise ValueError("자료 ID, 제목, 자료 구분 또는 출처가 비어 있습니다.")
        if not valid_source_url(row.get("source_url")):
            raise ValueError(f"잘못된 출처 URL: {row['id']}")
        record = {
            field: row[field].strip()
            for field in (*fields, "date", "album", "source_url")
            if isinstance(row.get(field), str) and row[field].strip()
        }
        key = record["id"].casefold()
        previous = records_by_id.get(key)
        if previous is not None:
            if {**record, "id": previous["id"]} != previous:
                raise ValueError(f"같은 자료 ID의 내용이 다릅니다: {row['id']}")
            continue
        records_by_id[key] = record
    return list(records_by_id.values())
