"""Export the approved Google Sheets tab as the site's validated JSON snapshot."""

import argparse
import csv
import json
import os
import sys
from collections import Counter
from pathlib import Path
from tempfile import TemporaryDirectory

from server.tae_website_data import SNAPSHOT, load_website_records, valid_source_url


COLUMNS = {
    "레코드 ID": "id",
    "자료 구분": "kind",
    "제목": "title",
    "기준일(수집값)": "date",
    "날짜 기준": "date_meaning",
    "날짜 정밀도": "date_precision",
    "곡 ID": "song_id",
    "앨범·발매작": "album",
    "수록·공개 유형": "record_type",
    "출처명": "source",
    "출처 URL": "source_url",
}
REQUIRED_FIELDS = ("id", "kind", "title", "source", "source_url")


def convert(input_path, output_path):
    records_by_id = {}
    with input_path.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream, strict=True)
        if reader.fieldnames != list(COLUMNS):
            raise ValueError("‘웹사이트용 데이터’ 탭에서 내려받은 CSV인지 확인하세요. 열 이름이나 순서가 다릅니다.")

        for row in reader:
            if None in row or any(value is None for value in row.values()):
                raise ValueError(f"CSV {reader.line_num}행의 열 개수가 다릅니다.")
            record = {key: row[column].strip() for column, key in COLUMNS.items() if row[column].strip()}
            if not record:
                continue
            missing = [column for column, key in COLUMNS.items() if key in REQUIRED_FIELDS and key not in record]
            if missing:
                raise ValueError(f"CSV {reader.line_num}행의 필수값이 비어 있습니다: {', '.join(missing)}")
            if not valid_source_url(record["source_url"]):
                raise ValueError(f"CSV {reader.line_num}행의 출처 URL이 올바르지 않습니다: {record['id']}")
            record["publication_status"] = "포함"
            record_id = record["id"].casefold()
            previous = records_by_id.get(record_id)
            if previous is not None:
                if {**record, "id": previous["id"]} != previous:
                    raise ValueError(f"CSV {reader.line_num}행에서 같은 자료 ID의 내용이 다릅니다: {record['id']}")
                continue
            records_by_id[record_id] = record

    records = list(records_by_id.values())
    if not records:
        raise ValueError("CSV에 공개 데이터가 없습니다. 기존 JSON을 교체하지 않았습니다.")
    snapshot = {
        "source": {"website_sheet": "웹사이트용 데이터", "scope": "공개 대상 탭에 등록된 자료"},
        "summary": {"website_ready_records": len(records), "by_kind": dict(Counter(row["kind"] for row in records))},
        "records": records,
    }
    with TemporaryDirectory(dir=output_path.parent, prefix=".tae-website-") as directory:
        draft = Path(directory) / output_path.name
        draft.write_text(json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
        load_website_records(draft)
        # The server either reads the last valid snapshot or the complete new one.
        os.replace(draft, output_path)
    return len(records)


def main():
    parser = argparse.ArgumentParser(description="웹사이트용 데이터 탭의 CSV를 변환하고 검사합니다.")
    parser.add_argument("csv", type=Path, help="웹사이트용 데이터 탭에서 내려받은 CSV")
    parser.add_argument("--output", type=Path, default=SNAPSHOT, help="별도 검수용 JSON 경로")
    args = parser.parse_args()
    try:
        if args.csv.resolve() == args.output.resolve():
            raise ValueError("입력 CSV와 출력 JSON은 서로 다른 파일이어야 합니다.")
        count = convert(args.csv, args.output)
    except (OSError, ValueError, csv.Error) as error:
        print(f"변환 실패: {error}", file=sys.stderr)
        return 1
    print(f"검사 통과: {count}건 저장 ({args.output})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
