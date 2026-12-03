"""팀에서 사용할 수 있는 원본 CSV를 가져오고 실행 기록을 남깁니다."""
import argparse
import csv
import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

SOURCES = (
    ("tracks.csv", "BTS 곡 목록", "24602004", ("곡 ID", "곡명", "근거 ID (프로젝트)")),
    ("charts.csv", "BTS 미국·영국 차트", "24602005", ("시장", "차트", "근거 ID (프로젝트)")),
    ("research.csv", "T-02 조사", "24602002", ("근거 ID (프로젝트)", "자료명")),
    ("sources.csv", "T-03 수집", "24602008", ("수집처 ID (프로젝트)", "공식 출처")),
)


def import_csv(path, required):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        headers = reader.fieldnames or []
        missing = [name for name in required if name not in headers]
        if missing:
            raise ValueError(f"{path.name}: 필수 열 없음 ({', '.join(missing)})")
        records = []
        excluded = 0
        for line_index, row in enumerate(reader, start=2):
            if None in row or None in row.values():
                raise ValueError(f"{path.name}: {line_index}행의 열 개수가 헤더와 다릅니다.")
            if not any(value.strip() for value in row.values()):
                continue
            if path.name == "charts.csv" and row["시장"].strip() == "영국":
                excluded += 1
                continue
            if path.name == "tracks.csv":
                row.pop("영국 싱글 차트", None)
            records.append((line_index, row))
    out_headers = [name for name in headers if path.name != "tracks.csv" or name != "영국 싱글 차트"]
    return out_headers, records, excluded


def collect(input_dir, output_dir, source_spreadsheet=None):
    """입력에 저장된 조사 위치를 유지하고, 주소를 받으면 기존 행 위치를 채웁니다."""
    base = source_spreadsheet.split("#", 1)[0].split("?", 1)[0] + "#gid=" if source_spreadsheet else ""
    started = datetime.now(timezone.utc)
    loaded = [
        (filename, tab, gid, *import_csv(input_dir / filename, required))
        for filename, tab, gid, required in SOURCES
    ]
    output_dir.mkdir(parents=True, exist_ok=True)
    run = output_dir / (started.strftime("run-%Y%m%dT%H%M%S") + "-" + uuid4().hex[:8])
    manifest = {"collected_at_utc": started.isoformat(), "mode": "local_csv_import", "files": []}
    with TemporaryDirectory(dir=output_dir, prefix=".p2-t04-") as staging:
        bundle = Path(staging) / "bundle"
        bundle.mkdir()
        for filename, tab, gid, headers, records, excluded in loaded:
            input_file = input_dir / filename
            row_link_column = "조사 시트 행"
            output_headers = headers.copy()
            if row_link_column not in output_headers:
                output_headers.append(row_link_column)
            source_sheets = set()
            with (bundle / filename).open("w", encoding="utf-8-sig", newline="") as target:
                writer = csv.DictWriter(target, fieldnames=output_headers)
                writer.writeheader()
                for line_index, row in records:
                    row_link = row.get(row_link_column) or ""
                    if not row_link and base:
                        row_link = f"{base}{gid}&range=A{line_index}"
                    writer.writerow({**row, row_link_column: row_link})
                    if row_link:
                        source_sheets.add(row_link.split("&range=", 1)[0])
            manifest["files"].append({
                "file": filename,
                "tab": tab,
                "source_sheet": min(source_sheets, default=None),
                "source_sheets": sorted(source_sheets),
                "input_sha256": hashlib.sha256(input_file.read_bytes()).hexdigest(),
                "collected_rows": len(records),
                "excluded_uk_chart_rows": excluded,
            })
        (bundle / "manifest.json").write_text(
            json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        bundle.rename(run)
    return run, manifest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, required=True, help="4개 CSV가 있는 폴더")
    parser.add_argument("--output", type=Path, default=Path("collected"), help="수집 결과 폴더")
    parser.add_argument("--source-spreadsheet", help="기존 탭 번호를 가진 팀 시트 주소(선택)")
    args = parser.parse_args()
    try:
        run, manifest = collect(args.input, args.output, args.source_spreadsheet)
    except (OSError, UnicodeError, csv.Error, ValueError) as error:
        print(f"수집 실패: {error}", file=sys.stderr)
        return 1
    for source in manifest["files"]:
        print(f"{source['file']}: {source['collected_rows']}건")
    print(f"결과 폴더: {run}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
