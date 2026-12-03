"""T-04 수집본을 보존하면서 곡명·날짜·차트·국가 표기를 통일합니다."""
import argparse
import csv
import json
import re
import sys
import unicodedata
from collections import Counter
from datetime import date, datetime, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4


SCHEMAS = {
    "tracks": ("발매·수록일", "release_or_track_listing", {
        "record_id": "근거 ID (프로젝트)", "track_id": "곡 ID", "title": "곡명",
        "album": "앨범·발매작", "category": "분류", "chart_summary_raw": "미국 Hot 100",
        "verification_note": "비고", "source_name": "발매 근거",
    }),
    "charts": ("기록 기준일", "chart_reference", {
        "record_id": "근거 ID (프로젝트)", "track_id": "곡 ID", "title": "곡명",
        "country_name_raw": "시장", "chart_name_raw": "차트", "peak_rank_raw": "최고 순위",
        "weeks_on_chart_raw": "누적 진입(주)", "verification_note": "검증 메모", "source_name": "차트 출처",
    }),
    "research": ("날짜·기간", "research_record_period", {
        "record_id": "근거 ID (프로젝트)", "title": "자료명", "category": "분류",
        "description": "확인 내용", "status": "확인 상태", "verification_note": "활용·수집 기준",
        "source_name": "실제 출처", "source_identifier_raw": "원출처 ID 여부",
    }),
    "sources": ("확인일", "source_checked", {
        "record_id": "수집처 ID (프로젝트)", "title": "수집처·도구",
        "description": "확인 가능한 자료", "status": "접근 상태", "verification_note": "수집 기준",
        "source_name": "공식 출처", "source_identifier_raw": "원출처 식별자 여부",
    }),
}
LINKS = {"source_url": "원문 URL", "source_sheet_row_url": "조사 시트 행"}
OPTIONAL_FIELDS = {
    "research": {"source_registry_id": "수집처 ID (프로젝트)"},
    "sources": {
        "linked_evidence_ids_raw": "T-02 연결 근거 ID",
        "collection_method": "T-04 연계 방식",
        "collection_notes": "수집 조건·보조 확인",
        "supporting_source_url": "보조 확인 URL",
    },
}
RESEARCH_DATE_ROLES = {
    **dict.fromkeys((f"BTS-N{i:03d}" for i in range(88, 96)), "album_track_listing"),
    "BTS-N096": "official_blog_post",
    "BTS-N097": "single_release",
    "BTS-N098": "album_track_listing",
    "BTS-N099": "album_track_listing",
    "BTS-N100": "single_release",
    "BTS-N101": "album_track_listing",
    "BTS-N102": "local_broadcast",
    "BTS-N103": "local_concert",
    "BTS-N104": "local_broadcast",
    "BTS-N105": "local_ceremony",
    "BTS-N107": "announcement",
}
DATE_FIELDS = ("date_raw", "date_role", "date_precision", "date_start", "date_end",
               "date_year", "date_month")
MARKETS = {"미국": "US", "미합중국": "US", "united states": "US", "us": "US",
           "u.s.": "US", "usa": "US"}
CHARTS = {"billboard hot 100": ("Billboard Hot 100", "BILLBOARD_HOT_100"),
          "hot 100": ("Billboard Hot 100", "BILLBOARD_HOT_100"),
          "the billboard hot 100": ("Billboard Hot 100", "BILLBOARD_HOT_100")}


def clean(value):
    return " ".join(unicodedata.normalize("NFC", value).split())


def date_fields(raw, role):
    value = clean(raw)
    result = dict.fromkeys(DATE_FIELDS, "")
    result.update(date_raw=raw, date_role=role)
    if not value:
        result["date_precision"] = "missing"
    elif re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        day = date.fromisoformat(value)
        result.update(date_precision="day", date_start=day.isoformat(), date_end=day.isoformat(),
                      date_year=day.year, date_month=day.month)
    elif re.fullmatch(r"\d{4}-\d{2}-\d{2}\s*[~～]\s*\d{4}-\d{2}-\d{2}", value):
        start, end = (date.fromisoformat(x.strip()) for x in re.split("[~～]", value))
        if start > end:
            raise ValueError(f"시작일이 종료일보다 늦습니다: {raw!r}")
        result.update(date_precision="range", date_start=start.isoformat(), date_end=end.isoformat(),
                      date_year=start.year if start.year == end.year else "",
                      date_month=start.month if (start.year, start.month) == (end.year, end.month) else "")
    elif re.fullmatch(r"\d{4}-\d{2}", value):
        month = date.fromisoformat(value + "-01")
        result.update(date_precision="month", date_year=month.year, date_month=month.month)
    else:
        year = re.fullmatch(r"(\d{4})\s*(년|평가연도|시상식)?", value)
        if not year:
            raise ValueError(f"지원하지 않는 날짜 형식: {raw!r}")
        kind = {"평가연도": "evaluation_year", "시상식": "ceremony_year"}.get(year[2], "year")
        result.update(date_precision=kind, date_year=int(year[1]))
    return result


def chart_integer(value):
    if not value.strip():
        return ""
    match = re.fullmatch(r"\s*([0-9]+)\s*(?:위|주)?\s*", value)
    if not match:
        raise ValueError(f"차트 수치 형식 오류: {value!r}")
    return int(match[1])


def read_table(path, fields):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        if missing := set(fields) - set(reader.fieldnames or []):
            raise ValueError(f"{path.name}: 필수 열 누락 {sorted(missing)}")
        return list(reader)


def normalize(input_dir, output_dir):
    manifest = json.loads((input_dir / "manifest.json").read_text(encoding="utf-8-sig"))
    source_counts = {item["file"]: item["collected_rows"] for item in manifest["files"]}
    tables = {}
    for kind, (date_column, role, aliases) in SCHEMAS.items():
        aliases = {**aliases, **LINKS}
        source = read_table(input_dir / f"{kind}.csv", [date_column, *aliases.values()])
        if len(source) != source_counts[f"{kind}.csv"]:
            raise ValueError(f"{kind}: T-04 실행 기록과 행 수가 다릅니다")
        normalized = []
        for raw in source:
            try:
                item = {"dataset": kind, **{k: raw[v] for k, v in aliases.items()}}
                item.update({name: raw.get(column, "") for name, column in OPTIONAL_FIELDS.get(kind, {}).items()})
                item["title_raw"] = item["title"]
                item["title"] = clean(item["title"])
                date_role = role
                if kind == "research":
                    record_id = item["record_id"]
                    date_role = RESEARCH_DATE_ROLES.get(record_id, role)
                    text = " ".join((item["description"], item["verification_note"]))
                    related = list(dict.fromkeys(re.findall(r"\bBTS-\d{3}\b", text)))
                    item["related_track_ids"] = "|".join(related)
                    item["track_relationship"] = (
                        "original_track_candidate" if raw["분류"] == "음원 버전 보완" else
                        "associated_track" if related else ""
                    )
                item.update(date_fields(raw[date_column], date_role))
                if kind == "charts":
                    market = clean(item["country_name_raw"]).casefold()
                    chart = clean(item["chart_name_raw"]).casefold()
                    item["country_code"] = MARKETS[market]
                    item["chart_name"], item["chart_code"] = CHARTS[chart]
                    item["peak_rank"] = chart_integer(item["peak_rank_raw"])
                    item["weeks_on_chart"] = chart_integer(item["weeks_on_chart_raw"])
                normalized.append(item)
            except (ValueError, KeyError) as error:
                raise ValueError(f"{kind}/{raw.get(aliases['record_id'], '?')}: {error}") from error
        if not normalized:
            raise ValueError(f"{kind}: 입력 행 없음")
        tables[kind] = normalized

    report = {
        "t04_run": input_dir.name,
        "t04_collected_at_utc": manifest["collected_at_utc"],
        "normalized_at_utc": datetime.now(timezone.utc).isoformat(),
        "counts": {name: len(rows) for name, rows in tables.items()},
        "date_precision": dict(Counter(row["date_precision"] for rows in tables.values() for row in rows)),
        "chart_missing_peak_rank": sum(row["peak_rank"] == "" for row in tables["charts"]),
        "chart_missing_weeks_on_chart": sum(row["weeks_on_chart"] == "" for row in tables["charts"]),
    }
    output_dir.mkdir(parents=True, exist_ok=True)
    run = output_dir / f"{input_dir.name}-normalized-{uuid4().hex[:8]}"
    with TemporaryDirectory(dir=output_dir, prefix=".t05-") as stage:
        bundle = Path(stage) / "bundle"
        bundle.mkdir()
        for name, rows in tables.items():
            with (bundle / f"{name}.csv").open("w", encoding="utf-8-sig", newline="") as stream:
                writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
                writer.writeheader()
                writer.writerows(rows)
        (bundle / "manifest.json").write_text(
            json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        bundle.rename(run)
    return run, report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, required=True, help="T-04 수집 결과 폴더")
    parser.add_argument("--output", type=Path, default=Path("standardized"), help="표준 CSV 저장 폴더")
    args = parser.parse_args()
    try:
        run, report = normalize(args.input, args.output)
    except (OSError, ValueError, KeyError, csv.Error) as error:
        print(f"T-05 정제 실패: {error}", file=sys.stderr)
        return 1
    print(json.dumps({"output": str(run), **report}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
