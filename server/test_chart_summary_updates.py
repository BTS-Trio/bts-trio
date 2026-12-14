"""Dated chart summary corrections; isolated SQLite, no production writes."""
import copy
import json
import tempfile
import unittest
from pathlib import Path
from .research_core import ROOT, SNAPSHOT, ResearchStore, apply_chart_summary_updates, digest, normalize_team


class ChartSummaryUpdatesTest(unittest.TestCase):
    def setUp(self):
        self.snapshot = json.loads(SNAPSHOT.read_text(encoding="utf-8"))
        self.rows = [normalize_team(row) for row in self.snapshot["records"]]
        self.provenance = {"type": "team_sheet_snapshot",
            "sheet_id": self.snapshot["source_spreadsheet_id"], "sheet": self.snapshot["source_sheet"],
            "retrieved_on": self.snapshot["retrieved_on"], "hash": digest(self.snapshot)}

    def test_only_verified_summaries_change_and_original_dates_survive(self):
        before = copy.deepcopy(self.rows)
        updated = apply_chart_summary_updates(self.rows)
        expected = {"BTS-CHT-054": (1,20), "BTS-CHT-055": (25,5),
                    "BTS-CHT-056": (33,5), "BTS-CHT-063": (56,2)}
        changed = []
        for old, new in zip(self.rows, updated):
            if old == new:
                continue
            changed.append(old["id"])
            self.assertEqual((new["peak_position"],new["weeks_on_chart"]),expected[old["id"]])
            self.assertEqual(new["original"],old["original"])
            self.assertEqual(new["original_date"],old["original_date"])
            self.assertEqual(new["review_status"],"pending")
            self.assertEqual(new["summary_as_of"],"2026-12-10")
        self.assertEqual(set(changed),set(expected))
        self.assertEqual(self.rows,before)

    def test_reimport_is_idempotent_and_previous_approval_becomes_stale(self):
        updated = apply_chart_summary_updates(self.rows)
        with tempfile.TemporaryDirectory() as directory:
            store = ResearchStore(Path(directory)/"synthetic.sqlite3")
            store.import_records(self.rows,self.provenance)
            store.review("record","BTS-CHT-054","approved","synthetic_fixture",
                         "Synthetic test only; not a real approval",
                         "https://example.org/synthetic","Synthetic quotation")
            self.assertEqual(store.import_records(updated,self.provenance),
                             {"inserted":0,"updated":4,"unchanged":len(self.rows)-4})
            self.assertEqual(store.latest_review("record","BTS-CHT-054")["decision"],"stale_review")
            self.assertEqual(store.import_records(updated,self.provenance),
                             {"inserted":0,"updated":0,"unchanged":len(self.rows)})
            draft = store.make_draft(["BTS-CHT-054"])
            self.assertIn("2026-12-10 확인 기준",draft["text"])
            self.assertIn("첫 진입일 2026-04-04 당시의 누적 수치",draft["text"])
            self.assertNotIn("팀 조사표에는",draft["text"])
            remaining = store.detect()
            self.assertEqual([row["evidence_ids"] for row in remaining],[["BTS-CHT-026"]])


if __name__ == "__main__":
    unittest.main()
