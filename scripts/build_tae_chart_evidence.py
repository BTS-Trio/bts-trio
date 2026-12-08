"""Build radar candidates from Tae's source-checked chart and award records."""

import argparse
import json
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "data/team/tae_chart_award_evidence.json"
OUTPUT = ROOT / "server/tae_chart_radar.json"
WEEK = timedelta(days=7)


def required(row, field):
    value = row.get(field)
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{field} 값이 비어 있습니다.")
    return value.strip()


def day(value):
    parsed = date.fromisoformat(value)
    if parsed.isoformat() != value:
        raise ValueError(f"날짜를 YYYY-MM-DD 형식으로 입력하세요: {value}")
    return parsed


def source_url(value):
    address = urlsplit(value)
    if (address.scheme != "https" or not address.hostname or address.username
            or address.password or any(char.isspace() or char == chr(92) for char in value)):
        raise ValueError(f"올바른 HTTPS 원문 링크가 필요합니다: {value}")
    return value


def parse_observation(row):
    chart = required(row, "chart_code")
    basis = required(row, "date_type")
    entity = required(row, "entity_type")
    entity_field = {"곡": "song_id", "앨범": "album_id", "아티스트": "artist"}.get(entity)
    if entity_field is None:
        raise ValueError(f"알 수 없는 집계 대상: {entity}")
    subject = required(row, entity_field)
    if chart == "circle-digital" and row["title"] == "NORMAL (Explicit Ver.)":
        # The catalogue shares the base song ID with this separately ranked version.
        subject += ":explicit"
    when = day(required(row, "reference_date"))
    start = row.get("period_start")
    end = row.get("period_end")
    if bool(start) != bool(end):
        raise ValueError("집계 시작일과 종료일을 함께 입력하세요.")
    if start and day(end) - day(start) != timedelta(days=6):
        raise ValueError("주간 집계 기간은 7일이어야 합니다.")
    if basis == "집계 종료일" and (not end or day(end) != when):
        raise ValueError("기준 날짜가 집계 종료일과 일치해야 합니다.")
    rank = int(required(row, "rank"))
    if not 1 <= rank <= 1000:
        raise ValueError("순위는 1~1000 사이여야 합니다.")
    observation = {
        "id": row["evidence_id"],
        "week": when.isoformat(),
        "date_type": basis,
        "rank": rank,
        "source_name": required(row, "source_name"),
        "source_url": source_url(required(row, "source_url")),
    }
    return (chart, basis, entity, subject), when, observation


def build_snapshot(input_path=SOURCE):
    rows = json.loads(input_path.read_text(encoding="utf-8-sig"))
    if not isinstance(rows, list) or not rows:
        raise ValueError("근거 자료에는 한 건 이상의 기록이 필요합니다.")
    by_id = {}
    groups = defaultdict(dict)
    awards = defaultdict(int)
    for line, row in enumerate(rows, 1):
        try:
            if not isinstance(row, dict):
                raise ValueError("각 기록은 JSON 객체여야 합니다.")
            evidence_id = required(row, "evidence_id")
            if evidence_id in by_id:
                if by_id[evidence_id] != row:
                    raise ValueError(f"같은 근거 ID에 다른 값이 있습니다: {evidence_id}")
                continue
            by_id[evidence_id] = row
            if row.get("record_type") == "weekly_chart":
                key, when, observation = parse_observation(row)
                if when in groups[key]:
                    raise ValueError(f"같은 차트·대상·주차가 중복됩니다: {evidence_id}")
                groups[key][when] = (row, observation)
            elif row.get("record_type") == "award":
                result = required(row, "award_result")
                if result not in {"수상", "후보"}:
                    raise ValueError(f"알 수 없는 시상 결과: {result}")
                required(row, "chart_or_award")
                required(row, "award_category")
                day(required(row, "reference_date"))
                source_url(required(row, "source_url"))
                awards[result] += 1
            else:
                raise ValueError("자료 구분을 확인하세요.")
        except (TypeError, ValueError) as error:
            raise ValueError(f"근거 자료 {line}번째 기록: {error}") from error

    candidates = []
    gap_count = 0
    for observations in groups.values():
        dates = sorted(observations)
        for earlier, later in zip(dates, dates[1:]):
            if later - earlier != WEEK:
                gap_count += 1
                continue
            _, previous = observations[earlier]
            row, current = observations[later]
            change = previous["rank"] - current["rank"]
            if change == 0:
                continue
            direction = "상승" if change > 0 else "하락"
            title = required(row, "title")
            chart = required(row, "chart_or_award")
            candidates.append({
                "id": current["id"],
                "title": f"{title}, {chart} {abs(change)}계단 {direction}",
                "reason": f"같은 차트의 연속 두 주를 비교했습니다. {previous['rank']}위에서 {current['rank']}위로 {abs(change)}계단 {direction}했습니다.",
                "status": "pending",
                "chart": chart,
                "market": required(row, "market"),
                "previous": previous,
                "current": current,
            })
    candidates.sort(key=lambda row: (
        row["current"]["week"], abs(row["previous"]["rank"] - row["current"]["rank"]), row["id"]
    ), reverse=True)
    return {
        "chart_count": sum(map(len, groups.values())),
        "win_count": awards["수상"],
        "nomination_count": awards["후보"],
        "nonconsecutive_interval_count": gap_count,
        "records": candidates,
    }


def main():
    parser = argparse.ArgumentParser(description="BTS 주간 차트 근거에서 탐사 후보를 만듭니다.")
    parser.add_argument("--input", type=Path, default=SOURCE, help="검증한 근거 JSON")
    parser.add_argument("--check", action="store_true", help="저장된 결과와 다시 계산한 결과가 일치하는지 확인")
    args = parser.parse_args()
    try:
        snapshot = build_snapshot(args.input)
        content = json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n"
        if args.check:
            if OUTPUT.read_text(encoding="utf-8") != content:
                raise ValueError("저장된 후보가 달라요. --check 없이 실행해 갱신하세요.")
        else:
            with TemporaryDirectory(dir=OUTPUT.parent) as directory:
                temporary = Path(directory) / OUTPUT.name
                temporary.write_text(content, encoding="utf-8", newline="\n")
                temporary.replace(OUTPUT)
    except (OSError, ValueError) as error:
        parser.exit(1, f"{error}\n")
    print(f"주간 차트 {snapshot['chart_count']}건, 수상 {snapshot['win_count']}건, 후보 이력 {snapshot['nomination_count']}건")
    print(f"기사 후보 {len(snapshot['records'])}건, 주차 간격으로 비교를 건너뛴 구간 {snapshot['nonconsecutive_interval_count']}건")


if __name__ == "__main__":
    main()
