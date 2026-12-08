import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from scripts.build_tae_chart_evidence import build_snapshot


def normal_chart_row(week, rank, archive_week, *, out_of_chart=False):
    return {
        "evidence_id": f"TEST-BTS-183-hot-100-{week}",
        "record_type": "weekly_chart",
        "chart_code": "hot-100",
        "date_type": "차트 표기일",
        "entity_type": "곡",
        "song_id": "BTS-183",
        "reference_date": week,
        "title": "NORMAL",
        "chart_or_award": "Billboard Hot 100",
        "market": "미국",
        "rank": rank,
        "chart_status": "out_of_chart" if out_of_chart else "ranked",
        "source_name": "aCharts (테스트용 순위 아카이브)",
        "source_url": f"https://acharts.co/us_singles_top_100/2026/{archive_week}",
    }


class ChartReentryTest(unittest.TestCase):
    # Archive rows for April 18, July 25 and August 1. The Billboard Pro archive
    # is separate; the example is corroborated by Yonhap, July 29, 2026.
    last_ranked = normal_chart_row("2026-04-18", "82", 16)
    prior = normal_chart_row("2026-07-25", "", 30, out_of_chart=True)
    comeback = normal_chart_row("2026-08-01", "33", 31)

    def snapshot(self, *rows):
        with TemporaryDirectory() as directory:
            path = Path(directory) / "evidence.json"
            path.write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
            return build_snapshot(path)

    def test_only_sourced_chart_exit_produces_reentry(self):
        event, = self.snapshot(self.comeback, self.last_ranked, self.prior)["reentries"]
        self.assertEqual(event["last_ranked"]["rank"], 82)
        self.assertIsNone(event["previous"]["rank"])
        self.assertEqual(event["previous"]["week"], "2026-07-25")
        self.assertEqual(event["current"]["rank"], 33)
        self.assertEqual(event["current"]["id"], self.comeback["evidence_id"])
        self.assertEqual(event["previous"]["source_url"], self.prior["source_url"])

    def test_skips_missing_week_without_confirmed_exit(self):
        self.assertNotIn("reentries", self.snapshot(self.last_ranked, self.comeback))

    def test_skips_first_observed_appearance_without_earlier_ranking(self):
        self.assertNotIn("reentries", self.snapshot(self.prior, self.comeback))

    def test_skips_off_chart_record_if_immediately_previous_week_is_unknown(self):
        older_exit = normal_chart_row("2026-04-25", "", 17, out_of_chart=True)
        self.assertNotIn("reentries", self.snapshot(self.last_ranked, older_exit, self.comeback))

    def test_rejects_an_exit_that_has_a_rank(self):
        with self.assertRaisesRegex(ValueError, "순위 칸을 비워야"):
            self.snapshot(self.last_ranked, dict(self.prior, rank="99"), self.comeback)

    def test_official_circle_case_has_three_evidence_links(self):
        records = build_snapshot()["reentries"]
        event = next(row for row in records if row["id"] == "CHART-BTS-154-circle-digital-2026-03-28")
        evidence = [event[key] for key in ("last_ranked", "previous", "current")]
        self.assertEqual([row["rank"] for row in evidence], [165, None, 166])
        self.assertEqual(len({row["source_url"] for row in evidence}), 3)
        self.assertTrue(all(row["source_url"].startswith("https://circlechart.kr/") for row in evidence))


if __name__ == "__main__":
    unittest.main()
