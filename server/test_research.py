import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from server.main import app
from server.chart_observations import load_weekly_observations
from server.research_core import ResearchStore, normalize_team
from server.evidence_search import search_records
from server.bert_adapter import classify
from server.pipeline import run_job


class ResearchTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.db_path = Path(self.temp.name) / "test.sqlite3"
        self.store = ResearchStore(self.db_path)
        self.store.bootstrap()

    def test_real_team_snapshot_counts_and_missing_not_zero(self):
        s = self.store.status()
        self.assertEqual(s["team_records"], 317)
        self.assertEqual(s["chart_summary_records"], 41)
        self.assertEqual(s["peak_non_null"], 41)
        self.assertEqual(s["weeks_non_null"], 40)
        weekly = load_weekly_observations(Path(__file__).resolve().parents[1])
        self.assertEqual(s["weekly_observations"], len(weekly))
        self.assertEqual([c["evidence_ids"] for c in self.store.detect()], [["BTS-CHT-026"]])

    def test_import_idempotence_versioning_and_transaction_rollback(self):
        self.assertEqual(self.store.bootstrap()["unchanged"], 317)
        before = self.store.status()["counts"]["versions"]
        row = self.store.get("record", "G-02")
        row.pop("provenance")
        row["record"] = "Changed fixture value"
        provenance = {"type": "test"}
        self.store.import_records([row], provenance)
        self.assertEqual(self.store.status()["counts"]["versions"], before+1)
        bad = {"id": "BAD", "title": "Bad", "url": "javascript:alert(1)"}
        row["record"] = "Must roll back"
        with self.assertRaises(ValueError):
            self.store.import_records([row, bad], provenance)
        self.assertEqual(self.store.get("record", "G-02")["record"], "Changed fixture value")

    def test_butter_does_not_match_dynamite_or_butterfly(self):
        found = self.store.search("BTS Butter 그래미 수상 기록")
        self.assertTrue(found)
        self.assertTrue(all(r["title"] == "Butter" for r in found))
        found = search_records([{"id": "A", "title": "Butter"}, {"id": "B", "title": "Butterfly"}], "Butterfly")
        self.assertEqual([r["id"] for r in found], ["B"])

    def test_multi_song_and_id_search(self):
        result = self.store.search("Butter Dynamite")
        self.assertEqual({r["title"] for r in result}, {"Butter", "Dynamite"})
        result = self.store.search("G-02")
        self.assertEqual([r["id"] for r in result], ["G-02"])

    def test_three_verdicts_and_summary_is_not_weekly(self):
        rid = "BTS-CHT-038"
        row = self.store.get("record", rid)
        self.assertEqual(self.store.verify(rid, "peak_position", row["peak_position"])["verdict"], "match")
        self.assertEqual(self.store.verify(rid, "peak_position", 99)["verdict"], "mismatch")
        self.assertEqual(self.store.verify(rid, "current_week_rank", 1)["verdict"], "insufficient")
        missing = self.store.detect()[0]["evidence_ids"][0]
        self.assertEqual(self.store.verify(missing, "weeks_on_chart", 0)["verdict"], "insufficient")

    def test_weekly_record_keeps_its_evidence_id_in_search_and_draft(self):
        rid = "CHART-BTS-164-hot-100-2021-06-05"
        row = self.store.get("record", rid)
        self.assertEqual((row["event_date"], row["rank"]), ("2021-06-05", 1))
        self.assertEqual([r["id"] for r in self.store.search(rid)], [rid])
        self.assertEqual(self.store.verify(rid, "rank", 1)["verdict"], "match")
        self.assertEqual(self.store.verify(rid, "current_week_rank", 1)["verdict"], "insufficient")
        draft = self.store.make_draft([rid])
        self.assertEqual(draft["evidence_ids"], [rid])
        self.assertIn("기준일 2021-06-05", draft["text"])
        self.assertEqual(draft["status"], "pending")

    def test_review_requires_real_source_quote_and_preserves_prior_events(self):
        with self.assertRaises(ValueError):
            self.store.review("record", "G-02", "approved", "Test reviewer", "Test only", "https://example.org", "")
        self.store.review("record", "G-02", "approved", "Test reviewer", "Synthetic test only", "https://example.org", "Synthetic source excerpt")
        self.store.review("record", "G-02", "correction_requested", "Test reviewer", "Synthetic correction")
        self.assertEqual(self.store.latest_review("record", "G-02")["decision"], "correction_requested")
        self.assertEqual(self.store.status()["counts"]["reviews"], 2)

    def test_draft_export_requires_source_and_draft_approval(self):
        draft = self.store.make_draft(["G-02"])
        self.assertIn("[G-02]", draft["text"])
        with self.assertRaises(ValueError):
            self.store.export_draft(draft["id"])
        self.store.review("draft", draft["id"], "approved", "Test reviewer", "Synthetic test")
        with self.assertRaises(ValueError):
            self.store.export_draft(draft["id"])
        self.store.review("record", "G-02", "approved", "Test reviewer", "Synthetic test", "https://example.org", "Synthetic source excerpt")
        self.assertEqual(self.store.export_draft(draft["id"])["id"], draft["id"])

    def test_changed_evidence_invalidates_review_and_old_draft(self):
        self.store.review("record", "G-02", "approved", "Test reviewer", "Test", "https://example.org", "Synthetic excerpt")
        draft = self.store.make_draft(["G-02"])
        self.store.review("draft", draft["id"], "approved", "Test reviewer", "Test")
        row = self.store.get("record", "G-02")
        row["record"] = "Updated fixture"
        self.store.import_records([row], {"type": "test"})
        self.assertEqual(self.store.latest_review("record", "G-02")["decision"], "stale_review")
        with self.assertRaises(ValueError):
            self.store.export_draft(draft["id"])

    def test_bert_unconfigured_does_not_claim_a_fact_verdict(self):
        with patch.dict(os.environ, {"BTS_TRIO_BERT_MODEL": ""}):
            self.assertEqual(classify("Example")["status"], "unavailable")

    def test_job_runs_saved_snapshot_and_records_status(self):
        result = run_job(self.store)
        self.assertEqual(result["status"], "completed")
        self.assertEqual(result["candidates"], 1)
        self.assertEqual(self.store.status()["counts"]["jobs"], 1)

    def test_api_contract_and_review_gate(self):
        with patch.dict(os.environ, {"BTS_TRIO_RESEARCH_DB": str(self.db_path)}):
            client = TestClient(app)
            self.assertEqual(client.get("/research-workbench").status_code, 200)
            self.assertEqual(client.get("/api/research/status").json()["team_records"], 317)
            self.assertEqual(client.post("/api/research/search", json={"question": "Butter"}).status_code, 200)
            self.assertEqual(client.post("/api/research/search", json={"question": " "}).status_code, 422)
            response = client.post("/api/research/verify", json={"record_id": "G-02", "field": "title", "expected": "Butter"})
            self.assertEqual(response.json()["verdict"], "match")
            self.assertEqual(client.post("/api/research/verify", json={"record_id": "G-02", "field": "title", "expected": True}).status_code, 422)
            self.assertEqual(client.post("/api/research/search", json={"question": "Butter"}, headers={"Origin": "https://unrelated.example"}).status_code, 403)
            draft = client.post("/api/research/drafts", json={"evidence_ids": ["G-02"]}).json()
            self.assertEqual(client.get("/api/research/drafts/"+draft["id"]+"/export").status_code, 422)


if __name__ == "__main__":
    unittest.main()
