"""검수한 BTS 주간 차트 순위로 레이더 화면용 자료를 생성한다."""

import argparse
import csv
import json
import re
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
INPUT = ROOT / "data/team/bts_weekly_charts.csv"
CATALOG = ROOT / "public/data/bts_song_catalog.json"
OUTPUT = ROOT / "src/bts-chart-radar.json"
FIELDS = ["song_id", "chart", "week", "rank", "source_url"]
CHARTS = {
    "hot-100": ("Billboard Hot 100", "미국", 100),
    "billboard-global-excl-us": ("Billboard Global Excl. U.S.", "미국 제외 글로벌", 200),
}


def read_observations(path, songs):
    groups = defaultdict(dict)
    with path.open(encoding="utf-8-sig", newline="") as source:
        rows = csv.DictReader(source)
        if rows.fieldnames != FIELDS:
            raise ValueError("CSV 첫 줄의 열 이름과 순서를 확인하세요.")
        for row in rows:
            try:
                if None in row or any(not isinstance(row[field], str) for field in FIELDS):
                    raise ValueError("입력 열 개수가 맞지 않습니다.")
                song_id, chart, week, rank_text, url = (row[field].strip() for field in FIELDS)
                if song_id not in songs or chart not in CHARTS:
                    raise ValueError("곡 ID 또는 차트 코드가 등록되어 있지 않습니다.")
                if not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", week):
                    raise ValueError("차트 표기일을 YYYY-MM-DD 형식으로 입력하세요.")
                day = date.fromisoformat(week)
                if day.weekday() != 5:
                    raise ValueError("Billboard 주간 차트의 토요일 표기일을 입력하세요.")
                if not re.fullmatch(r"[1-9][0-9]{0,2}", rank_text) or int(rank_text) > CHARTS[chart][2]:
                    raise ValueError("순위가 차트 범위를 벗어났습니다.")
                if url != f"https://ca.billboard.com/charts/{chart}/{week}":
                    raise ValueError("해당 날짜와 차트의 Billboard 원출처 주소를 입력하세요.")
                observations = groups[song_id, chart]
                rank = int(rank_text)
                if day in observations and observations[day]["rank"] != rank:
                    raise ValueError("같은 곡·차트·주에 서로 다른 순위가 들어 있습니다.")
                observations[day] = {
                    "evidence_id": f"CHART-{song_id}-{chart}-{week}",
                    "week": week,
                    "rank": rank,
                    "source_url": url,
                }
            except ValueError as error:
                raise ValueError(f"CSV {rows.line_num}번째 줄. {error}") from error
    if not groups:
        raise ValueError("검수한 주간 순위 자료가 비어 있습니다.")
    return groups


def build_report(input_path=INPUT, catalog_path=CATALOG):
    catalog = json.loads(catalog_path.read_text(encoding="utf-8-sig"))
    songs = {item["song_id"]: item["title"] for item in catalog["songs"]}
    groups = read_observations(input_path, songs)
    series = []
    candidates = []
    for (song_id, chart), observations in sorted(groups.items()):
        name, market, _ = CHARTS[chart]
        label = {"title": songs[song_id], "chart": name, "market": market}
        weeks = sorted(observations)
        series.append({**label, "id": f"{song_id}-{chart}", "observations": [observations[day] for day in weeks]})
        for previous_day, current_day in zip(weeks, weeks[1:]):
            if current_day - previous_day != timedelta(days=7):
                continue
            previous, current = observations[previous_day], observations[current_day]
            change = previous["rank"] - current["rank"]
            if change:
                candidates.append({
                    **label,
                    "id": current["evidence_id"],
                    "change": change,
                    "previous": previous,
                    "current": current,
                })
    candidates.sort(key=lambda row: (row["current"]["week"], abs(row["change"]), row["id"]), reverse=True)
    return {
        "observation_count": sum(len(observations) for observations in groups.values()),
        "series": series,
        "candidates": candidates,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="저장된 자료가 CSV와 일치하는지 확인")
    args = parser.parse_args()
    try:
        report = build_report()
        result = json.dumps(report, ensure_ascii=False, indent=2) + "\n"
        if args.check:
            if not OUTPUT.is_file() or OUTPUT.read_text(encoding="utf-8") != result:
                raise ValueError("레이더 자료가 최신 CSV와 다릅니다. --check 없이 다시 실행하세요.")
        else:
            with TemporaryDirectory(dir=OUTPUT.parent) as directory:
                temporary = Path(directory) / OUTPUT.name
                temporary.write_text(result, encoding="utf-8", newline="\n")
                temporary.replace(OUTPUT)
    except (OSError, ValueError, KeyError) as error:
        parser.exit(1, f"{error}\n")
    print(f"주간 순위 {report['observation_count']}건, 기사 후보 {len(report['candidates'])}건")


if __name__ == "__main__":
    main()
